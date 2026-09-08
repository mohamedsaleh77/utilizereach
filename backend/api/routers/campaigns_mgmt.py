"""
Campaign management + monitoring (A/B).

A campaign targets a segment, carries A/B email variants, and is sent by the
paced warmup sender (which tags each send with campaign_id + variant). All
stats here are computed live from sent_emails so they are always accurate.

Routes use explicit sub-paths (/list, /create, /detail/{id}) so they never
clash with the existing campaigns router (/start, /status).
"""
import re
from datetime import datetime, timedelta, timezone
from typing import Optional, List
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from database.client import get_supabase_admin_client
from database.pg import execute_sql

router = APIRouter(prefix="/api/campaigns", tags=["campaigns-mgmt"])


class Variant(BaseModel):
    label: str                 # "A", "B", ...
    subject: str
    body: str                  # HTML; {first_name} / {company} placeholders allowed


class Followup(BaseModel):
    after_days: int = 4
    subject: str
    body: str


class CampaignCreate(BaseModel):
    name: str
    description: Optional[str] = None
    segment: Optional[str] = None       # target segment key
    target_count: int = 100
    daily_cap: int = 20
    variants: List[Variant] = []
    followups: List[Followup] = []
    status: str = "active"              # active | draft | paused


class CampaignUpdate(BaseModel):
    """Partial update — only the fields present are written."""
    name: Optional[str] = None
    description: Optional[str] = None
    segment: Optional[str] = None
    target_count: Optional[int] = None
    daily_cap: Optional[int] = None
    variants: Optional[List[Variant]] = None
    followups: Optional[List[Followup]] = None
    status: Optional[str] = None


class FollowupCohort(BaseModel):
    """Queue a follow-up to one engagement cohort of a campaign."""
    cohort: str                      # sent | opened | clicked
    subject: str
    body: str
    delay_days: int = 0              # 0 = as soon as the sender next runs
    dry_run: bool = False            # preview only, write nothing


# Cohorts are *exclusive* and mirror the Status column in Recent Sends:
# a send that was clicked counts as 'clicked', not also 'opened'.
# Repliers and bounces are never a follow-up target and are excluded here.
_COHORT_SQL = {
    "sent":    "se.opened_at IS NULL AND se.clicked_at IS NULL",
    "opened":  "se.opened_at IS NOT NULL AND se.clicked_at IS NULL",
    "clicked": "se.clicked_at IS NOT NULL",
}


def _cohort_rows(cid: str, cohort: str) -> list:
    """Sends in this cohort that are still legitimate follow-up targets."""
    where = _COHORT_SQL[cohort]
    return execute_sql(
        "SELECT se.id AS sent_email_id, se.lead_id, se.recipient_email, se.recipient_name, "
        "       se.gmail_thread_id, l.company_name, l.decision_maker_title "
        "FROM sent_emails se "
        "LEFT JOIN scraped_leads l ON l.id = se.lead_id "
        "WHERE se.campaign_id = %s "
        f"  AND {where} "
        # Never chase someone who already answered, or a dead address.
        "  AND se.replied_at IS NULL "
        "  AND se.bounced_at IS NULL "
        "  AND COALESCE(se.status, '') <> 'bounced' "
        # Respect the suppression lists.
        "  AND NOT EXISTS (SELECT 1 FROM email_unsubscribes u "
        "                  WHERE lower(u.email) = lower(se.recipient_email)) "
        "  AND NOT EXISTS (SELECT 1 FROM email_exclusions x "
        "                  WHERE lower(x.email) = lower(se.recipient_email)) "
        # Don't stack a second follow-up on someone already waiting for one.
        "  AND NOT EXISTS (SELECT 1 FROM email_queue q "
        "                  WHERE q.campaign_id = se.campaign_id "
        "                    AND lower(q.recipient_email) = lower(se.recipient_email) "
        "                    AND q.status = 'pending') "
        "ORDER BY se.sent_at DESC",
        [cid],
    ) or []


def _stats_row(cid: str) -> dict:
    """
    Headline stats. `sent` counts every message including follow-ups, but
    `reached` counts distinct people — progress against target_count must use
    `reached`, or a follow-up wave pushes a campaign past 100% without having
    contacted anyone new.
    """
    rows = execute_sql(
        "SELECT count(*) sent, "
        "count(DISTINCT lower(recipient_email)) reached, "
        "count(*) FILTER (WHERE variant LIKE 'F%%') followups, "
        "count(opened_at) opened, count(clicked_at) clicked, count(replied_at) replied, "
        "count(bounced_at) bounced "
        "FROM sent_emails WHERE campaign_id = %s", [cid])
    r = rows[0] if rows else {}
    sent = r.get("sent", 0) or 0
    def pct(n): return round((n or 0) / sent * 100, 1) if sent else 0.0
    return {
        "sent": sent,
        "reached": r.get("reached", 0) or 0,
        "followups": r.get("followups", 0) or 0,
        "opened": r.get("opened", 0) or 0, "clicked": r.get("clicked", 0) or 0,
        "replied": r.get("replied", 0) or 0, "bounced": r.get("bounced", 0) or 0,
        "open_rate": pct(r.get("opened")), "click_rate": pct(r.get("clicked")),
        "reply_rate": pct(r.get("replied")),
    }


@router.get("/list")
async def list_campaigns():
    """All campaigns with live headline stats + progress."""
    try:
        sb = get_supabase_admin_client()
        res = sb.table("campaigns").select("*").order("created_at", desc=True).execute()
        out = []
        for c in (res.data or []):
            s = _stats_row(c["id"])
            target = c.get("target_count") or 0
            out.append({
                "id": c["id"], "name": c["name"], "description": c.get("description"),
                "segment": c.get("segment"), "status": c.get("status", "draft"),
                "target_count": target, "daily_cap": c.get("daily_cap"),
                "variant_count": len(c.get("variants") or []),
                "created_at": c.get("created_at"),
                # Progress = distinct people reached, capped at 100. Follow-ups
                # re-contact the same person and must not inflate it.
                "progress": min(100.0, round(s["reached"] / target * 100, 1)) if target else 0.0,
                **s,
            })
        return {"campaigns": out, "total": len(out)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to list campaigns: {e}")


@router.get("/detail/{cid}")
async def campaign_detail(cid: str):
    """One campaign: headline stats + per-variant A/B + per-persona + recent sends."""
    try:
        sb = get_supabase_admin_client()
        res = sb.table("campaigns").select("*").eq("id", cid).execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Campaign not found")
        c = res.data[0]

        # per-variant A/B
        vrows = execute_sql(
            "SELECT COALESCE(variant,'(none)') variant, count(*) sent, "
            "count(opened_at) opened, count(clicked_at) clicked, count(replied_at) replied "
            "FROM sent_emails WHERE campaign_id=%s GROUP BY 1 ORDER BY 1", [cid])
        def pct(n, d): return round((n or 0) / d * 100, 1) if d else 0.0
        variants_stats = [{
            "variant": r["variant"], "sent": r["sent"], "opened": r["opened"],
            "clicked": r["clicked"], "replied": r["replied"],
            "open_rate": pct(r["opened"], r["sent"]), "click_rate": pct(r["clicked"], r["sent"]),
            "reply_rate": pct(r["replied"], r["sent"]),
        } for r in (vrows or [])]

        # per-persona
        prows = execute_sql(
            "SELECT from_email, count(*) sent, count(opened_at) opened, count(replied_at) replied "
            "FROM sent_emails WHERE campaign_id=%s GROUP BY 1 ORDER BY 2 DESC", [cid])
        personas = [{
            "from_email": r["from_email"], "sent": r["sent"], "opened": r["opened"],
            "replied": r["replied"], "open_rate": pct(r["opened"], r["sent"]),
        } for r in (prows or [])]

        # recent sends
        recent = execute_sql(
            "SELECT id, recipient_name, recipient_email, from_email, subject, variant, status, "
            "sent_at, opened_at, clicked_at, replied_at FROM sent_emails "
            "WHERE campaign_id=%s ORDER BY sent_at DESC LIMIT 50", [cid])

        # follow-up sends (variant starts with 'F')
        fu = execute_sql("SELECT count(*) n FROM sent_emails WHERE campaign_id=%s AND variant LIKE 'F%%'", [cid])
        followup_sent = (fu[0]["n"] if fu else 0) or 0

        return {
            "campaign": {
                "id": c["id"], "name": c["name"], "description": c.get("description"),
                "segment": c.get("segment"), "status": c.get("status"),
                "target_count": c.get("target_count"), "daily_cap": c.get("daily_cap"),
                "variants": c.get("variants") or [], "followups": c.get("followups") or [],
                "created_at": c.get("created_at"),
            },
            "stats": _stats_row(cid),
            "variants_stats": variants_stats,
            "personas": personas,
            "followup_sent": followup_sent,
            "recent": recent or [],
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load campaign: {e}")


@router.post("/create")
async def create_campaign(payload: CampaignCreate):
    try:
        sb = get_supabase_admin_client()
        # normalize variant labels A, B, C...
        variants = []
        for i, v in enumerate(payload.variants):
            variants.append({"label": v.label or chr(65 + i), "subject": v.subject, "body": v.body})
        row = {
            "name": payload.name.strip(),
            "description": payload.description,
            "segment": payload.segment,
            "target_count": payload.target_count,
            "daily_cap": payload.daily_cap,
            "variants": variants,
            "followups": [f.dict() for f in payload.followups],
            "status": payload.status,
        }
        row = {k: v for k, v in row.items() if v is not None}
        created = sb.table("campaigns").insert(row).execute()
        return {"success": True, "campaign": created.data[0]}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create campaign: {e}")


@router.patch("/update/{cid}")
async def update_campaign(cid: str, payload: CampaignUpdate):
    """Edit an existing campaign. Only supplied fields change."""
    try:
        sb = get_supabase_admin_client()
        row: dict = {}

        if payload.name is not None:
            if not payload.name.strip():
                raise HTTPException(status_code=400, detail="Name cannot be empty")
            row["name"] = payload.name.strip()
        if payload.description is not None:
            row["description"] = payload.description
        if payload.segment is not None:
            row["segment"] = payload.segment
        if payload.target_count is not None:
            row["target_count"] = payload.target_count
        if payload.daily_cap is not None:
            row["daily_cap"] = payload.daily_cap
        if payload.variants is not None:
            row["variants"] = [
                {"label": v.label or chr(65 + i), "subject": v.subject, "body": v.body}
                for i, v in enumerate(payload.variants)
            ]
        if payload.followups is not None:
            row["followups"] = [f.dict() for f in payload.followups]
        if payload.status is not None:
            if payload.status not in ("active", "paused", "draft", "completed"):
                raise HTTPException(status_code=400, detail="Invalid status")
            row["status"] = payload.status

        if not row:
            raise HTTPException(status_code=400, detail="No fields to update")

        res = sb.table("campaigns").update(row).eq("id", cid).execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Campaign not found")
        return {"success": True, "campaign": res.data[0]}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update campaign: {e}")


@router.post("/{cid}/set-status")
async def set_status(cid: str, body: dict):
    status = (body or {}).get("status")
    if status not in ("active", "paused", "draft", "completed"):
        raise HTTPException(status_code=400, detail="Invalid status")
    try:
        sb = get_supabase_admin_client()
        res = sb.table("campaigns").update({"status": status}).eq("id", cid).execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Campaign not found")
        return {"success": True, "campaign": res.data[0]}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to set status: {e}")


@router.get("/{cid}/followup/preview")
async def preview_followup(cid: str, cohort: str):
    """Who would receive a follow-up for this cohort, and *why* anyone is skipped."""
    if cohort not in _COHORT_SQL:
        raise HTTPException(status_code=400, detail=f"Unknown cohort: {cohort}")
    try:
        eligible = _cohort_rows(cid, cohort)

        # One reason per person, first match wins, in the same order the
        # guardrails apply — so the counts add up to the whole cohort.
        breakdown = execute_sql(
            "SELECT reason, count(*) AS n FROM ("
            "  SELECT CASE"
            "    WHEN se.replied_at IS NOT NULL THEN 'replied'"
            "    WHEN se.bounced_at IS NOT NULL OR COALESCE(se.status,'') = 'bounced' THEN 'bounced'"
            "    WHEN EXISTS (SELECT 1 FROM email_unsubscribes u"
            "                 WHERE lower(u.email) = lower(se.recipient_email)) THEN 'unsubscribed'"
            "    WHEN EXISTS (SELECT 1 FROM email_exclusions x"
            "                 WHERE lower(x.email) = lower(se.recipient_email)) THEN 'excluded'"
            "    WHEN EXISTS (SELECT 1 FROM email_queue q"
            "                 WHERE q.campaign_id = se.campaign_id"
            "                   AND lower(q.recipient_email) = lower(se.recipient_email)"
            "                   AND q.status = 'pending') THEN 'pending_followup'"
            "    ELSE 'eligible' END AS reason"
            "  FROM sent_emails se"
            f"  WHERE se.campaign_id = %s AND {_COHORT_SQL[cohort]}"
            ") t GROUP BY reason",
            [cid],
        ) or []
        reasons = {r["reason"]: r["n"] for r in breakdown if r["reason"] != "eligible"}

        return {
            "cohort": cohort,
            "eligible": len(eligible),
            "skipped": sum(reasons.values()),
            "reasons": reasons,
            "recipients": [
                {"email": r["recipient_email"], "name": r["recipient_name"],
                 "company": r.get("company_name")}
                for r in eligible[:25]
            ],
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to preview follow-up: {e}")


@router.get("/{cid}/followup/queue")
async def followup_queue(cid: str):
    """Everything queued for this campaign, with its current state."""
    try:
        rows = execute_sql(
            "SELECT id, recipient_email, recipient_name, cohort, subject, status, "
            "       scheduled_for, sent_at, retry_count, error_message "
            "FROM email_queue WHERE campaign_id = %s "
            "ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'failed' THEN 1 ELSE 2 END, "
            "         scheduled_for ASC",
            [cid],
        ) or []
        summary: dict = {}
        for r in rows:
            s = r.get("status") or "pending"
            summary[s] = summary.get(s, 0) + 1
        return {"total": len(rows), "summary": summary, "items": rows}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load follow-up queue: {e}")


@router.delete("/{cid}/followup/queue/{qid}")
async def cancel_queued_followup(cid: str, qid: str):
    """Cancel a single pending follow-up before it goes out."""
    try:
        rows = execute_sql(
            "DELETE FROM email_queue WHERE id = %s AND campaign_id = %s AND status = 'pending' "
            "RETURNING recipient_email",
            [qid, cid],
        )
        if not rows:
            raise HTTPException(status_code=404, detail="Not found, or already sent")
        return {"success": True, "cancelled": rows[0]["recipient_email"]}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to cancel: {e}")


@router.post("/{cid}/followup")
async def queue_followup(cid: str, payload: FollowupCohort):
    """
    Queue a follow-up to one engagement cohort.

    Rows land in email_queue for the paced sender to pick up, so follow-ups
    obey the same warmup pacing as first sends instead of going out in a burst.
    """
    if payload.cohort not in _COHORT_SQL:
        raise HTTPException(status_code=400, detail=f"Unknown cohort: {payload.cohort}")
    if not payload.subject.strip():
        raise HTTPException(status_code=400, detail="Subject is required")
    if not payload.body.strip():
        raise HTTPException(status_code=400, detail="Body is required")

    try:
        camp = execute_sql("SELECT id, name, daily_cap FROM campaigns WHERE id = %s", [cid])
        if not camp:
            raise HTTPException(status_code=404, detail="Campaign not found")

        rows = _cohort_rows(cid, payload.cohort)
        if payload.dry_run:
            return {"success": True, "dry_run": True, "would_queue": len(rows)}
        if not rows:
            return {"success": True, "queued": 0, "detail": "No eligible recipients"}

        # Stagger across days so a follow-up wave can't exceed the campaign's
        # daily cap — the same guardrail the first send respects.
        cap = max(1, (camp[0].get("daily_cap") or 20))
        sb = get_supabase_admin_client()
        queued = 0
        for i, r in enumerate(rows):
            day_offset = payload.delay_days + (i // cap)
            when = datetime.now(timezone.utc) + timedelta(days=day_offset)
            first_name = (r.get("recipient_name") or "").split(" ")[0]
            company = r.get("company_name") or "your team"

            def fill(text: str) -> str:
                return text.replace("{first_name}", first_name).replace("{company}", company)

            sb.table("email_queue").insert({
                "campaign_id": cid,
                "lead_id": r.get("lead_id"),
                "recipient_email": r["recipient_email"],
                "recipient_name": r.get("recipient_name"),
                "recipient_company": r.get("company_name"),
                "recipient_title": r.get("decision_maker_title"),
                "subject": fill(payload.subject.strip()),
                "body_html": fill(payload.body),
                "variant": "F1",         # counted by the detail endpoint's variant LIKE 'F%'
                "cohort": payload.cohort,
                # Deliver inside the original thread rather than as a new cold email.
                "gmail_thread_id": r.get("gmail_thread_id"),
                "in_reply_to": r.get("sent_email_id"),
                "scheduled_for": when.isoformat(),
                "priority": 10,          # follow-ups outrank cold first sends
                "status": "pending",
            }).execute()
            queued += 1

        return {
            "success": True,
            "queued": queued,
            "cohort": payload.cohort,
            "spread_over_days": (len(rows) - 1) // cap + 1,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to queue follow-up: {e}")


@router.delete("/remove/{cid}")
async def remove_campaign(cid: str):
    try:
        sb = get_supabase_admin_client()
        # detach sends (keep them, just clear the link)
        execute_sql("UPDATE sent_emails SET campaign_id=NULL WHERE campaign_id=%s", [cid])
        sb.table("campaigns").delete().eq("id", cid).execute()
        return {"success": True}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete campaign: {e}")
