import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Megaphone, Plus, X, Users, Eye, MousePointerClick, MessageCircle, Mail,
  TrendingUp, Play, Pause, Trophy, ChevronRight, ChevronDown, Loader2, Target, Clock,
  Pencil, Trash2, AlertTriangle, Send,
} from 'lucide-react';
import { EmailDetailModal } from '../components/EmailDetailModal';
import { FollowupEditor, type Followup } from '../components/FollowupEditor';

const API_BASE = import.meta.env.VITE_API_URL || '';

interface Campaign {
  id: string; name: string; description?: string; segment?: string; status: string;
  target_count: number; daily_cap?: number; variant_count: number; created_at?: string;
  progress: number; sent: number; reached: number; followups: number;
  opened: number; clicked: number; replied: number;
  open_rate: number; click_rate: number; reply_rate: number;
}
interface Seg { key: string; label: string; color?: string; lead_count?: number; }

const LEADAUTOMATION_BODY =
  "<p>Hi {first_name},</p>" +
  "<p>I'm reaching out from LeadAutomation, an AI meeting assistant built for teams working across Malay and English, because I think it could genuinely fit the way you work.</p>" +
  "<p>LeadAutomation joins your calls and delivers best-in-class transcription in both languages, then automatically produces clean summaries, action items, and minutes, so nothing slips through after a meeting. You can also search across every past meeting in seconds, and it plugs straight into Microsoft Teams (Zoom, Slack, Discord, and Drive coming soon).</p>" +
  "<p>If your week runs on back-to-back meetings, this can quietly save you hours of note-taking and follow-up.</p>" +
  "<p>Open to a short call? You can <a href=\"https://example.com\">book a time here</a>.</p>" +
  "<p>Warm regards,<br>The LeadAutomation Team</p>" +
  "<p style=\"color:#888;font-size:12px\">example.com · AI meeting intelligence for Malay and English</p>";

// Same on-brand body; A/B on the subject line.
const DEFAULT_VARIANTS = [
  { label: 'A', subject: 'Meeting notes in Malay and English, handled', body: LEADAUTOMATION_BODY },
  { label: 'B', subject: 'Save hours on meeting notes every week', body: LEADAUTOMATION_BODY },
];

const statusColor = (s: string) =>
  s === 'active' ? 'bg-emerald-100 text-emerald-700'
    : s === 'paused' ? 'bg-amber-100 text-amber-700'
    : s === 'completed' ? 'bg-blue-100 text-blue-700'
    : 'bg-gray-100 text-gray-600';

export function Campaigns() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [segments, setSegments] = useState<Seg[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [cRes, sRes] = await Promise.all([
        fetch(`${API_BASE}/api/campaigns/list`, { cache: 'no-store' }),
        fetch(`${API_BASE}/api/segments/`, { cache: 'no-store' }),
      ]);
      const c = await cRes.json();
      const s = await sRes.json();
      setCampaigns(c.campaigns || []);
      setSegments(s.segments || []);
    } catch { /* ignore */ }
    setLoading(false);
  };
  useEffect(() => { fetchAll(); }, []);

  const setStatus = async (id: string, status: string) => {
    await fetch(`${API_BASE}/api/campaigns/${id}/set-status`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    fetchAll();
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-fuchsia-600 to-purple-600 flex items-center justify-center shadow-lg">
            <Megaphone className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Campaigns</h1>
            <p className="text-sm text-gray-500">Monitor each campaign, compare A/B variants, track the team</p>
          </div>
        </div>
        <button onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white font-medium shadow hover:shadow-lg transition-all">
          <Plus className="h-4 w-4" /> New Campaign
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-24 text-gray-500"><Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading…</div>
      ) : campaigns.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center shadow-sm">
          <Megaphone className="h-14 w-14 text-gray-300 mx-auto mb-4" />
          <p className="text-lg font-semibold text-gray-800">No campaigns yet</p>
          <p className="text-sm text-gray-500 mt-1 mb-5">Create one to target a segment with A/B-tested emails, sent at your warmup pace.</p>
          <button onClick={() => setShowCreate(true)} className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white font-medium">Create your first campaign</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {campaigns.map((c) => (
            <motion.div key={c.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-2xl border border-gray-200 shadow-sm hover:shadow-md transition-all cursor-pointer overflow-hidden"
              onClick={() => setOpenId(c.id)}>
              <div className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-bold text-gray-900 truncate">{c.name}</h3>
                    <p className="text-xs text-gray-500 mt-0.5">{c.segment || 'no segment'} · {c.variant_count} variant{c.variant_count === 1 ? '' : 's'}</p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${statusColor(c.status)}`}>{c.status}</span>
                </div>
                <div className="mt-4">
                  <div className="flex justify-between text-xs text-gray-500 mb-1">
                    <span>
                      {c.reached ?? c.sent} / {c.target_count} reached
                      {c.followups > 0 && <span className="text-gray-400"> · +{c.followups} follow-up{c.followups === 1 ? '' : 's'}</span>}
                    </span>
                    <span>{c.progress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-fuchsia-500 to-purple-600" style={{ width: `${Math.min(100, c.progress)}%` }} />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-4 text-center">
                  <Stat icon={<Eye className="h-4 w-4" />} label="Open" val={`${c.open_rate}%`} tone="text-amber-600" />
                  <Stat icon={<MousePointerClick className="h-4 w-4" />} label="Click" val={`${c.click_rate}%`} tone="text-blue-600" />
                  <Stat icon={<MessageCircle className="h-4 w-4" />} label="Reply" val={`${c.reply_rate}%`} tone="text-emerald-600" />
                </div>
              </div>
              <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100 bg-gray-50/60">
                <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                  {c.status === 'active'
                    ? <button onClick={() => setStatus(c.id, 'paused')} className="p-1.5 rounded-lg hover:bg-amber-50 text-amber-600" title="Pause"><Pause className="h-4 w-4" /></button>
                    : <button onClick={() => setStatus(c.id, 'active')} className="p-1.5 rounded-lg hover:bg-emerald-50 text-emerald-600" title="Activate"><Play className="h-4 w-4" /></button>}
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={(e) => { e.stopPropagation(); setEditId(c.id); }}
                    className="flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-gray-500 transition hover:bg-purple-50 hover:text-purple-600"
                    title="Edit campaign">
                    <Pencil className="h-4 w-4" /> Edit
                  </button>
                  <span className="h-4 w-px bg-gray-200" />
                  <span className="flex items-center gap-1 text-sm text-purple-600 font-medium">View <ChevronRight className="h-4 w-4" /></span>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {showCreate && <CreateModal segments={segments} onClose={() => setShowCreate(false)} onCreated={() => { setShowCreate(false); fetchAll(); }} />}
      </AnimatePresence>
      <AnimatePresence>
        {editId && (
          <CreateModal key={editId} campaignId={editId} segments={segments}
            onClose={() => setEditId(null)}
            onCreated={() => { setEditId(null); fetchAll(); }} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {openId && <DetailModal id={openId} onClose={() => setOpenId(null)} />}
      </AnimatePresence>
    </div>
  );
}

function Stat({ icon, label, val, tone }: { icon: React.ReactNode; label: string; val: string; tone: string }) {
  return (
    <div className="rounded-xl bg-gray-50 py-2">
      <div className={`flex items-center justify-center gap-1 ${tone}`}>{icon}<span className="font-bold text-sm">{val}</span></div>
      <p className="text-[10px] text-gray-400 uppercase tracking-wide mt-0.5">{label}</p>
    </div>
  );
}

function CreateModal({ segments, onClose, onCreated, campaignId }: {
  segments: Seg[]; onClose: () => void; onCreated: () => void; campaignId?: string;
}) {
  const isEdit = !!campaignId;
  const [name, setName] = useState('');
  const [segment, setSegment] = useState(segments[0]?.key || '');
  const [target, setTarget] = useState(100);
  const [dailyCap, setDailyCap] = useState(20);
  const [variants, setVariants] = useState(DEFAULT_VARIANTS.map((v) => ({ ...v })));
  const [followups, setFollowups] = useState<Followup[]>([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(isEdit);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Which variant bodies are expanded. Undefined = open, so they start expanded.
  const [collapsedBodies, setCollapsedBodies] = useState<Record<number, boolean>>({});
  const toggleBody = (i: number) => setCollapsedBodies((p) => ({ ...p, [i]: !p[i] }));

  // Prefill from the existing campaign when editing.
  useEffect(() => {
    if (!campaignId) return;
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(`${API_BASE}/api/campaigns/detail/${campaignId}`, { cache: 'no-store' });
        const d = await r.json();
        if (cancelled) return;
        const c = d.campaign || {};
        setName(c.name || '');
        setSegment(c.segment || segments[0]?.key || '');
        setTarget(c.target_count ?? 100);
        setDailyCap(c.daily_cap ?? 20);
        if (Array.isArray(c.variants) && c.variants.length) {
          setVariants(c.variants.map((v: any, i: number) => ({
            label: v.label || String.fromCharCode(65 + i),
            subject: v.subject || '',
            body: v.body || '',
          })));
        }
        setFollowups(Array.isArray(c.followups) ? c.followups : []);
      } catch {
        if (!cancelled) setErr('Could not load this campaign');
      }
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [campaignId]);

  const remove = async () => {
    setDeleting(true); setErr('');
    try {
      const res = await fetch(`${API_BASE}/api/campaigns/remove/${campaignId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error((await res.json()).detail || 'Failed to delete');
      onCreated();
    } catch (e: any) { setErr(e.message || 'Failed to delete'); setDeleting(false); }
  };

  const save = async () => {
    if (!name.trim()) { setErr('Name is required'); return; }
    setSaving(true); setErr('');
    try {
      // On edit, omit status so an existing paused/draft campaign isn't silently reactivated.
      const payload: Record<string, unknown> = {
        name, segment, target_count: target, daily_cap: dailyCap, variants, followups,
      };
      if (!isEdit) payload.status = 'active';

      const res = await fetch(
        isEdit ? `${API_BASE}/api/campaigns/update/${campaignId}` : `${API_BASE}/api/campaigns/create`,
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      if (!res.ok) throw new Error((await res.json()).detail || 'Failed');
      onCreated();
    } catch (e: any) { setErr(e.message || (isEdit ? 'Failed to save' : 'Failed to create')); }
    setSaving(false);
  };

  const labelCls = 'block text-sm font-medium text-gray-700 mb-2';
  const fieldCls = 'w-full px-4 py-2.5 bg-white border border-gray-300 rounded-xl text-sm text-gray-900 placeholder-gray-400 transition focus:outline-none focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10';
  const hintCls = 'mt-1.5 text-xs text-gray-500';

  return (
    <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 sm:p-6"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="flex w-full max-w-3xl max-h-[90vh] flex-col overflow-hidden bg-white rounded-2xl shadow-2xl"
        initial={{ y: 20, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 20, opacity: 0 }} onClick={(e) => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-8 py-6 border-b border-gray-100">
          <div>
            <h3 className="text-xl font-bold tracking-tight text-gray-900">{isEdit ? 'Edit Campaign' : 'New Campaign'}</h3>
            <p className="mt-1 text-sm text-gray-500">
              {isEdit
                ? 'Update targeting, pace and email copy. Sends already made are unaffected.'
                : 'Target a segment with A/B-tested emails, sent at your warmup pace.'}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close"
            className="shrink-0 p-2 -mr-2 rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        {loading ? (
          <div className="flex flex-1 items-center justify-center py-24 text-gray-500">
            <Loader2 className="mr-2 h-6 w-6 animate-spin" /> Loading campaign…
          </div>
        ) : (
        <div className="flex-1 overflow-y-auto px-8 py-8 space-y-10">

          {/* Basics */}
          <section className="space-y-6">
            <div>
              <label className={labelCls}>Campaign name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Q3 Malaysia Execs — Batch 1"
                className={fieldCls} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div>
                <label className={labelCls}>Segment</label>
                <select value={segment} onChange={(e) => setSegment(e.target.value)} className={fieldCls}>
                  {segments.map((s) => <option key={s.key} value={s.key}>{s.label} ({s.lead_count ?? 0})</option>)}
                </select>
                <p className={hintCls}>Who receives this</p>
              </div>
              <div>
                <label className={labelCls}>Target</label>
                <input type="number" value={target} onChange={(e) => setTarget(+e.target.value)} className={fieldCls} />
                <p className={hintCls}>Total leads to enroll</p>
              </div>
              <div>
                <label className={labelCls}>Emails/day</label>
                <input type="number" value={dailyCap} onChange={(e) => setDailyCap(+e.target.value)} className={fieldCls} />
                <p className={hintCls}>Daily sending pace</p>
              </div>
            </div>
          </section>

          {/* A/B variants */}
          <section className="pt-8 border-t border-gray-100">
            <div className="flex items-center gap-2.5">
              <Trophy className="h-[18px] w-[18px] text-fuchsia-600" />
              <h4 className="text-base font-semibold text-gray-900">A/B Variants</h4>
            </div>
            <p className="mt-1.5 text-sm text-gray-500">
              Traffic splits evenly. <span className="font-mono text-xs text-gray-600">{'{first_name}'}</span> and{' '}
              <span className="font-mono text-xs text-gray-600">{'{company}'}</span> fill in automatically.
            </p>

            <div className="mt-5 space-y-5">
              {variants.map((v, i) => (
                <div key={i} className="rounded-xl border border-gray-200 bg-gray-50/60 p-5">
                  <div className="flex items-center gap-2.5 mb-4">
                    <span className="h-7 w-7 shrink-0 rounded-full bg-fuchsia-600 text-white text-xs font-bold flex items-center justify-center">{v.label}</span>
                    <span className="text-sm font-semibold text-gray-800">Variant {v.label}</span>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <label className={labelCls}>Subject line</label>
                      <input value={v.subject} onChange={(e) => { const n = [...variants]; n[i] = { ...v, subject: e.target.value }; setVariants(n); }}
                        placeholder="Subject line" className={fieldCls} />
                    </div>
                    <div>
                      <button type="button" onClick={() => toggleBody(i)}
                        aria-expanded={!collapsedBodies[i]}
                        className="group flex w-full items-center justify-between gap-3 rounded-lg py-1 text-left transition hover:opacity-70">
                        <span className="text-sm font-medium text-gray-700">Email body</span>
                        <span className="flex items-center gap-1.5 text-xs text-gray-500">
                          {collapsedBodies[i] ? 'Show' : 'Hide'}
                          {collapsedBodies[i]
                            ? <ChevronRight className="h-4 w-4" />
                            : <ChevronDown className="h-4 w-4" />}
                        </span>
                      </button>

                      {collapsedBodies[i] ? (
                        <button type="button" onClick={() => toggleBody(i)}
                          className="mt-2 w-full truncate rounded-xl border border-dashed border-gray-300 bg-white/60 px-4 py-3 text-left text-xs text-gray-500 transition hover:border-gray-400 hover:text-gray-700">
                          {v.body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 110) || 'Empty — click to write the email'}…
                        </button>
                      ) : (
                        <textarea value={v.body} onChange={(e) => { const n = [...variants]; n[i] = { ...v, body: e.target.value }; setVariants(n); }}
                          rows={9}
                          className="mt-2 w-full px-4 py-3 bg-white border border-gray-300 rounded-xl font-mono text-[13px] leading-relaxed text-gray-900 transition resize-y focus:outline-none focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10" />
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-gray-500">A CTA link to example.com and the sender's name are appended automatically.</p>
          </section>

          {/* Follow-ups */}
          <section className="pt-8 border-t border-gray-100">
            <div className="flex items-center gap-2.5">
              <Clock className="h-[18px] w-[18px] text-indigo-600" />
              <h4 className="text-base font-semibold text-gray-900">Follow-up sequence</h4>
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500">Optional</span>
            </div>
            <p className="mt-1.5 mb-5 text-sm text-gray-500">Auto-sent only to leads who haven't replied.</p>
            <FollowupEditor value={followups} onChange={setFollowups} />
          </section>

          {err && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{err}</p>
          )}
        </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-8 py-5 border-t border-gray-100 bg-gray-50/60">
          {/* Delete lives here, kept far from the primary action */}
          <div>
            {isEdit && !loading && (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1.5 text-sm font-medium text-red-700">
                    <AlertTriangle className="h-4 w-4" /> Delete this campaign?
                  </span>
                  <button onClick={remove} disabled={deleting}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50">
                    {deleting ? 'Deleting…' : 'Yes, delete'}
                  </button>
                  <button onClick={() => setConfirmDelete(false)} disabled={deleting}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-gray-600 transition hover:bg-gray-200/70">
                    Keep
                  </button>
                </div>
              ) : (
                <button onClick={() => setConfirmDelete(true)}
                  className="flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 transition hover:bg-red-50">
                  <Trash2 className="h-4 w-4" /> Delete
                </button>
              )
            )}
          </div>

          <div className="flex gap-3">
            <button onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-gray-300 text-sm font-medium text-gray-700 transition hover:bg-white">
              Cancel
            </button>
            <button onClick={save} disabled={saving || loading || deleting}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-purple-600 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50">
              {saving ? (isEdit ? 'Saving…' : 'Creating…') : (isEdit ? 'Save changes' : 'Create & Activate')}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

// A send's status is the furthest stage it reached, matching the Status column.
const sendStatusOf = (e: any) =>
  e.replied_at ? 'replied' : e.clicked_at ? 'clicked' : e.opened_at ? 'opened' : 'sent';

const SKIP_REASON_LABEL: Record<string, string> = {
  replied: 'already replied',
  bounced: 'bounced',
  unsubscribed: 'unsubscribed',
  excluded: 'on the exclusion list',
  pending_followup: 'already have a follow-up queued',
};

// Each cohort tells you *why* the person went quiet, so each gets its own angle.
// Non-openers never saw the subject line — so they get the other A/B subject,
// which is already written and sitting on the campaign.
const FOLLOWUP_PLAYBOOK: Record<string, { label: string; why: string; subject: string; body: string }> = {
  sent: {
    label: 'never opened',
    why: 'The subject line did not land. Try the other A/B subject rather than the same one.',
    subject: '',   // filled from variant B at runtime
    body:
      '<p>Hi {first_name},</p>' +
      '<p>Resending in case this slipped past — I know inboxes are busy.</p>' +
      '<p>Short version: LeadAutomation handles meeting notes in Malay and English, ' +
      'so nothing gets lost after a call.</p>' +
      '<p>Worth a look?</p>',
  },
  opened: {
    label: 'opened, never clicked',
    why: 'They read it but the offer did not pull. Go shorter, one link, one concrete thing.',
    subject: 'A 60-second look at {company}’s meeting notes',
    body:
      '<p>Hi {first_name},</p>' +
      '<p>Keeping this to one line: here is a 60-second walkthrough of how ' +
      'LeadAutomation writes up a meeting in both Malay and English.</p>' +
      '<p><a href="https://example.com">Watch the 60-second demo</a></p>' +
      '<p>If it is not relevant, just say so and I will close the loop.</p>',
  },
  clicked: {
    label: 'clicked, never replied',
    why: 'Highest intent in the whole campaign. They went looking. Ask directly for time.',
    subject: 'Worth 15 minutes this week, {first_name}?',
    body:
      '<p>Hi {first_name},</p>' +
      '<p>I saw you had a look — happy to walk {company} through it properly.</p>' +
      '<p>Would 15 minutes Thursday or Friday work? I will keep it to the parts ' +
      'that matter for your team.</p>',
  },
};

function DetailModal({ id, onClose }: { id: string; onClose: () => void }) {
  const [data, setData] = useState<any>(null);
  const [emailId, setEmailId] = useState<string | null>(null);
  const [sendFilter, setSendFilter] = useState<'all' | 'sent' | 'opened' | 'clicked' | 'replied'>('all');
  const [followupCohort, setFollowupCohort] = useState<string | null>(null);
  const [queue, setQueue] = useState<any>(null);

  const loadQueue = () =>
    fetch(`${API_BASE}/api/campaigns/${id}/followup/queue`, { cache: 'no-store' })
      .then((r) => r.json()).then(setQueue).catch(() => {});
  useEffect(() => { loadQueue(); }, [id]);

  const cancelQueued = async (qid: string) => {
    await fetch(`${API_BASE}/api/campaigns/${id}/followup/queue/${qid}`, { method: 'DELETE' });
    loadQueue();
  };
  useEffect(() => {
    fetch(`${API_BASE}/api/campaigns/detail/${id}`, { cache: 'no-store' }).then((r) => r.json()).then(setData).catch(() => {});
  }, [id]);

  const vs = data?.variants_stats || [];
  const bestOpen = Math.max(0, ...vs.map((v: any) => v.open_rate));

  const recentAll: any[] = data?.recent || [];
  const sendCounts = recentAll.reduce(
    (acc: Record<string, number>, e: any) => { acc[sendStatusOf(e)]++; return acc; },
    { sent: 0, opened: 0, clicked: 0, replied: 0 },
  );
  const recentRows = sendFilter === 'all'
    ? recentAll
    : recentAll.filter((e) => sendStatusOf(e) === sendFilter);

  return (
    <motion.div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 backdrop-blur-sm p-4 sm:p-8"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl my-4"
        initial={{ y: 20, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 20, opacity: 0 }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-fuchsia-600 to-purple-600 flex items-center justify-center"><Megaphone className="h-5 w-5 text-white" /></div>
            <div className="min-w-0">
              <h3 className="font-bold text-gray-900 truncate">{data?.campaign?.name || 'Campaign'}</h3>
              <p className="text-xs text-gray-500">{data?.campaign?.segment} · target {data?.campaign?.target_count}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 text-gray-400"><X className="h-5 w-5" /></button>
        </div>
        {!data ? (
          <div className="flex items-center justify-center py-16 text-gray-500"><Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading…</div>
        ) : (
          <div className="p-5 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <Big label="Sent" val={data.stats.sent} icon={<Mail className="h-4 w-4" />} />
              <Big label="Opened" val={`${data.stats.open_rate}%`} icon={<Eye className="h-4 w-4" />} />
              <Big label="Clicked" val={`${data.stats.click_rate}%`} icon={<MousePointerClick className="h-4 w-4" />} />
              <Big label="Replied" val={`${data.stats.reply_rate}%`} icon={<MessageCircle className="h-4 w-4" />} />
              <Big label="Target" val={data.campaign.target_count} icon={<Target className="h-4 w-4" />} />
            </div>

            <div>
              <div className="flex items-center gap-2 mb-2 text-xs font-semibold text-gray-500 uppercase tracking-wide"><Trophy className="h-4 w-4 text-fuchsia-600" /> A/B Variants</div>
              <div className="overflow-x-auto rounded-xl border border-gray-200">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-gray-500"><tr>
                    <th className="text-left px-4 py-2">Variant</th><th className="text-right px-4 py-2">Sent</th>
                    <th className="text-right px-4 py-2">Open %</th><th className="text-right px-4 py-2">Click %</th><th className="text-right px-4 py-2">Reply %</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-100">
                    {vs.map((v: any) => (
                      <tr key={v.variant} className={v.open_rate === bestOpen && bestOpen > 0 ? 'bg-emerald-50/60' : ''}>
                        <td className="px-4 py-2 font-semibold text-gray-900 flex items-center gap-2">
                          {v.variant}{v.open_rate === bestOpen && bestOpen > 0 && <Trophy className="h-3.5 w-3.5 text-emerald-600" />}
                        </td>
                        <td className="px-4 py-2 text-right">{v.sent}</td>
                        <td className="px-4 py-2 text-right font-medium text-amber-600">{v.open_rate}%</td>
                        <td className="px-4 py-2 text-right text-blue-600">{v.click_rate}%</td>
                        <td className="px-4 py-2 text-right text-emerald-600">{v.reply_rate}%</td>
                      </tr>
                    ))}
                    {vs.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-400">No sends yet</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2 mb-2 text-xs font-semibold text-gray-500 uppercase tracking-wide"><Users className="h-4 w-4" /> By persona</div>
              <div className="flex flex-wrap gap-2">
                {(data.personas || []).map((p: any) => (
                  <div key={p.from_email} className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm">
                    <span className="font-medium text-gray-900">{(s => s.charAt(0).toUpperCase() + s.slice(1))(p.from_email.split('@')[0])}</span>
                    <span className="text-gray-400"> · {p.sent} sent · {p.open_rate}% open</span>
                  </div>
                ))}
                {(!data.personas || data.personas.length === 0) && <span className="text-sm text-gray-400">No sends yet</span>}
              </div>
            </div>

            {/* Follow-up queue — only shown once something has been queued */}
            {queue?.total > 0 && (
              <div>
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <Clock className="h-4 w-4 text-indigo-600" /> Follow-up queue
                  <span className="normal-case tracking-normal font-medium text-gray-400">
                    {Object.entries(queue.summary).map(([k, v]) => `${v} ${k}`).join(' · ')}
                  </span>
                </div>
                <div className="max-h-56 overflow-y-auto overflow-x-auto rounded-xl border border-gray-200">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-gray-50 text-gray-500"><tr>
                      <th className="px-4 py-2 text-left">Recipient</th>
                      <th className="px-4 py-2 text-left">Cohort</th>
                      <th className="px-4 py-2 text-left">Scheduled</th>
                      <th className="px-4 py-2 text-left">State</th>
                      <th className="px-4 py-2"></th>
                    </tr></thead>
                    <tbody className="divide-y divide-gray-100">
                      {queue.items.map((q: any) => (
                        <tr key={q.id} className="hover:bg-gray-50">
                          <td className="px-4 py-2">
                            <div className="font-medium text-gray-900">{q.recipient_name || '—'}</div>
                            <div className="text-xs text-gray-400">{q.recipient_email}</div>
                          </td>
                          <td className="px-4 py-2">
                            <span className="rounded-full bg-fuchsia-50 px-2 py-0.5 text-xs font-semibold text-fuchsia-700">{q.cohort || '—'}</span>
                          </td>
                          <td className="px-4 py-2 text-gray-600">
                            {q.scheduled_for ? new Date(q.scheduled_for).toLocaleDateString() : '—'}
                          </td>
                          <td className="px-4 py-2">
                            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                              q.status === 'sent' ? 'bg-emerald-100 text-emerald-700'
                                : q.status === 'failed' ? 'bg-red-100 text-red-700'
                                : q.status === 'skipped' ? 'bg-gray-100 text-gray-500'
                                : 'bg-amber-100 text-amber-700'}`}>
                              {q.status}
                            </span>
                            {q.error_message && (
                              <div className="mt-0.5 max-w-[16rem] truncate text-xs text-gray-400" title={q.error_message}>
                                {q.error_message}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2 text-right">
                            {q.status === 'pending' && (
                              <button onClick={() => cancelQueued(q.id)}
                                className="text-xs font-medium text-gray-400 transition hover:text-red-600">
                                Cancel
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-xs text-gray-400">
                  Pending follow-ups are sent by the hourly queue task, capped at the campaign’s daily limit.
                </p>
              </div>
            )}

            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  <TrendingUp className="h-4 w-4" /> Recent sends
                  {sendFilter !== 'all' && (
                    <span className="normal-case tracking-normal font-medium text-gray-400">
                      · {recentRows.length} of {recentAll.length}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {/* The filter above is already a segment — so act on it. */}
                  {FOLLOWUP_PLAYBOOK[sendFilter] && recentRows.length > 0 && (
                    <button
                      onClick={() => setFollowupCohort(sendFilter)}
                      className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-fuchsia-600 to-purple-600 px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95"
                      title={FOLLOWUP_PLAYBOOK[sendFilter].why}
                    >
                      <Send className="h-4 w-4" />
                      Follow up with these {recentRows.length}
                    </button>
                  )}
                  <select
                    value={sendFilter}
                    onChange={(e) => setSendFilter(e.target.value as typeof sendFilter)}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 transition focus:outline-none focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10"
                  >
                    <option value="all">All ({recentAll.length})</option>
                    <option value="sent">Sent ({sendCounts.sent})</option>
                    <option value="opened">Opened ({sendCounts.opened})</option>
                    <option value="clicked">Clicked ({sendCounts.clicked})</option>
                    <option value="replied">Replied ({sendCounts.replied})</option>
                  </select>
                </div>
              </div>
              <div className="overflow-x-auto rounded-xl border border-gray-200 max-h-72 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-gray-500 sticky top-0"><tr>
                    <th className="text-left px-4 py-2">#</th><th className="text-left px-4 py-2">Recipient</th><th className="text-left px-4 py-2">From</th>
                    <th className="text-left px-4 py-2">Var</th><th className="text-left px-4 py-2">Status</th><th className="px-4 py-2"></th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-100">
                    {recentRows.map((e: any, i: number) => (
                      <tr key={e.id} className="hover:bg-gray-50">
                        <td className="px-4 py-2 text-gray-400 tabular-nums">{i + 1}</td>
                        <td className="px-4 py-2"><div className="font-medium text-gray-900">{e.recipient_name || '—'}</div><div className="text-xs text-gray-400">{e.recipient_email}</div></td>
                        <td className="px-4 py-2 text-gray-600">{(s => s.charAt(0).toUpperCase() + s.slice(1))((e.from_email || '').split('@')[0])}</td>
                        <td className="px-4 py-2"><span className="px-2 py-0.5 rounded-full bg-fuchsia-50 text-fuchsia-700 text-xs font-semibold">{e.variant || '—'}</span></td>
                        <td className="px-4 py-2">{e.replied_at ? '💬 Replied' : e.clicked_at ? '🖱 Clicked' : e.opened_at ? '👁 Opened' : 'Sent'}</td>
                        <td className="px-4 py-2 text-right"><button onClick={() => setEmailId(e.id)} className="text-purple-600 text-xs font-medium">Details</button></td>
                      </tr>
                    ))}
                    {recentRows.length === 0 && (
                      <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-400">
                        {recentAll.length === 0 ? 'No sends yet' : `No ${sendFilter} sends`}
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </motion.div>
      <EmailDetailModal emailId={emailId} onClose={() => setEmailId(null)} />
      <AnimatePresence>
        {followupCohort && (
          <FollowupModal
            campaignId={id}
            cohort={followupCohort}
            altSubject={(data?.campaign?.variants || [])[1]?.subject || ''}
            onClose={() => setFollowupCohort(null)}
            onQueued={() => {
              setFollowupCohort(null);
              loadQueue();
              fetch(`${API_BASE}/api/campaigns/detail/${id}`, { cache: 'no-store' })
                .then((r) => r.json()).then(setData).catch(() => {});
            }}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function FollowupModal({ campaignId, cohort, altSubject, onClose, onQueued }: {
  campaignId: string; cohort: string; altSubject: string;
  onClose: () => void; onQueued: () => void;
}) {
  const play = FOLLOWUP_PLAYBOOK[cohort];
  const [subject, setSubject] = useState(play.subject || altSubject);
  const [body, setBody] = useState(play.body);
  const [delayDays, setDelayDays] = useState(cohort === 'clicked' ? 1 : 3);
  const [preview, setPreview] = useState<any>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<any>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    fetch(`${API_BASE}/api/campaigns/${campaignId}/followup/preview?cohort=${cohort}`, { cache: 'no-store' })
      .then((r) => r.json()).then(setPreview).catch(() => setErr('Could not load recipients'));
  }, [campaignId, cohort]);

  const queue = async () => {
    setSending(true); setErr('');
    try {
      const res = await fetch(`${API_BASE}/api/campaigns/${campaignId}/followup`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cohort, subject, body, delay_days: delayDays }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.detail || 'Failed to queue');
      setDone(j);
    } catch (e: any) { setErr(e.message || 'Failed to queue'); }
    setSending(false);
  };

  const labelCls = 'block text-sm font-medium text-gray-700 mb-2';
  const fieldCls = 'w-full px-4 py-2.5 bg-white border border-gray-300 rounded-xl text-sm text-gray-900 transition focus:outline-none focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10';

  return (
    <motion.div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 sm:p-6"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="flex w-full max-w-2xl max-h-[90vh] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        initial={{ y: 20, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 20, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}>

        <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-8 py-6">
          <div>
            <h3 className="text-xl font-bold tracking-tight text-gray-900">Follow up</h3>
            <p className="mt-1 text-sm text-gray-500">
              {preview ? <><span className="font-semibold text-gray-700">{preview.eligible} recipients</span> who {play.label}</> : 'Loading recipients…'}
            </p>
          </div>
          <button onClick={onClose} className="-mr-2 shrink-0 rounded-lg p-2 text-gray-400 transition hover:bg-gray-100"><X className="h-5 w-5" /></button>
        </div>

        {done ? (
          <div className="px-8 py-12 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100">
              <Send className="h-6 w-6 text-emerald-600" />
            </div>
            <p className="text-lg font-semibold text-gray-900">{done.queued} follow-ups queued</p>
            <p className="mt-1 text-sm text-gray-500">
              Spread over {done.spread_over_days} day{done.spread_over_days === 1 ? '' : 's'} to stay inside the campaign’s daily cap.
            </p>
            <button onClick={onQueued} className="mt-6 rounded-xl bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white">Done</button>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-6 overflow-y-auto px-8 py-6">
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-3">
                <p className="text-sm text-indigo-900"><span className="font-semibold">Why this angle:</span> {play.why}</p>
              </div>

              {preview && preview.skipped > 0 && (
                <div className="text-xs text-gray-500">
                  <span className="font-medium text-gray-600">{preview.skipped} skipped:</span>{' '}
                  {Object.entries(preview.reasons || {})
                    .map(([k, v]) => `${v} ${SKIP_REASON_LABEL[k] || k}`)
                    .join(' · ')}
                </div>
              )}

              {preview && preview.eligible === 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  Nobody left to follow up in this cohort — everyone has already replied,
                  bounced, or has a follow-up waiting in the queue.
                </div>
              )}

              <div>
                <label className={labelCls}>Subject</label>
                <input value={subject} onChange={(e) => setSubject(e.target.value)} className={fieldCls}
                  placeholder={cohort === 'sent' ? 'Using your variant B subject' : ''} />
                {cohort === 'sent' && altSubject && subject === altSubject && (
                  <p className="mt-1.5 text-xs text-gray-500">Prefilled with variant B’s subject — they never opened variant A’s.</p>
                )}
              </div>

              <div>
                <label className={labelCls}>Message</label>
                <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={9}
                  className="w-full resize-y rounded-xl border border-gray-300 bg-white px-4 py-3 font-mono text-[13px] leading-relaxed text-gray-900 transition focus:outline-none focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10" />
                <p className="mt-1.5 text-xs text-gray-500">Sent as a reply in the original thread. {'{first_name}'} and {'{company}'} fill in automatically.</p>
              </div>

              <div>
                <label className={labelCls}>Send after</label>
                <select value={delayDays} onChange={(e) => setDelayDays(+e.target.value)} className={fieldCls}>
                  <option value={0}>Right away</option>
                  <option value={1}>1 day</option>
                  <option value={3}>3 days</option>
                  <option value={7}>7 days</option>
                </select>
              </div>

              {preview?.recipients?.length > 0 && (
                <div>
                  <label className={labelCls}>Recipients</label>
                  <div className="max-h-32 overflow-y-auto rounded-xl border border-gray-200 divide-y divide-gray-100">
                    {preview.recipients.map((r: any) => (
                      <div key={r.email} className="flex items-center justify-between px-4 py-2 text-sm">
                        <span className="font-medium text-gray-800">{r.name || '—'}</span>
                        <span className="text-xs text-gray-400">{r.email}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {err && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{err}</p>}
            </div>

            <div className="flex justify-end gap-3 border-t border-gray-100 bg-gray-50/60 px-8 py-5">
              <button onClick={onClose} className="rounded-xl border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-white">Cancel</button>
              <button onClick={queue} disabled={sending || !preview?.eligible}
                className="rounded-xl bg-gradient-to-r from-fuchsia-600 to-purple-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50">
                {sending ? 'Queueing…' : `Queue ${preview?.eligible ?? 0} follow-ups`}
              </button>
            </div>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}

function Big({ label, val, icon }: { label: string; val: any; icon: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3">
      <div className="flex items-center gap-1.5 text-gray-400 text-xs">{icon}{label}</div>
      <p className="text-xl font-bold text-gray-900 mt-1">{val}</p>
    </div>
  );
}
