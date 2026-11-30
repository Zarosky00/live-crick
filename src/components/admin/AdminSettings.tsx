"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, CloudDownload, ExternalLink, KeyRound, Loader2, Save, XCircle } from "lucide-react";
import type { AdminData } from "@/hooks/useAdmin";
import { useToast } from "@/hooks/useToast";
import { cn, errorMessage } from "@/lib/utils";
import type { AdminSettings as Settings } from "@/types/cricket";
import { Button } from "../ui/button";
import { Field, Input } from "../ui/input";

function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-start justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-left hover:border-slate-700"
    >
      <span>
        <span className="block text-sm font-semibold text-slate-100">{label}</span>
        <span className="mt-0.5 block text-xs text-slate-500">{description}</span>
      </span>
      <span className={cn("relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-emerald-500" : "bg-slate-700")}>
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", checked ? "left-5.5" : "left-0.5")} />
      </span>
    </button>
  );
}

function SettingsForm({ settings, actions }: { settings: Settings; actions: AdminData["actions"] }) {
  const { toast } = useToast();
  const [sim, setSim] = useState(settings.simEnabled);
  const [real, setReal] = useState(settings.realDataEnabled);
  const [interval, setIntervalMinutes] = useState(String(settings.syncIntervalMinutes));
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (settings.simEnabled && !sim && !window.confirm("Turning off practice matches closes every running practice match and refunds open stakes. Continue?")) {
      return;
    }
    setSaving(true);
    try {
      await actions.updateSettings({ simEnabled: sim, realDataEnabled: real, syncIntervalMinutes: Number(interval) || 15 });
      toast({ variant: "success", title: "Settings saved" });
    } catch (error) {
      toast({ variant: "error", title: "Could not save", description: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const callsPerDay = Math.ceil((24 * 60) / Math.max(1, Number(interval) || 15));

  return (
    <section className="space-y-3 rounded-2xl border border-slate-800 bg-panel/80 p-4">
      <h3 className="text-sm font-bold text-white">Match feeds</h3>
      <Toggle
        checked={real}
        onChange={setReal}
        label="Real cricket data"
        description="Pull live international and domestic matches from CricketData.org and settle match-winner and first-innings markets from official results."
      />
      <Toggle
        checked={sim}
        onChange={setSim}
        label="Practice matches"
        description="Simulated ball-by-ball matches with over-by-over markets, so there is always something to play."
      />
      <Field label="Real-data refresh interval (minutes)" hint={`≈ ${callsPerDay} API calls per day. The free CricketData.org plan allows 100.`}>
        <Input value={interval} onChange={(e) => setIntervalMinutes(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))} inputMode="numeric" className="max-w-40 font-mono" />
      </Field>
      <Button onClick={save} disabled={saving}>
        {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
        Save settings
      </Button>
    </section>
  );
}

export function AdminSettings({ data }: { data: AdminData }) {
  const { toast } = useToast();
  const [key, setKey] = useState("");
  const [savingKey, setSavingKey] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const settings = data.settings;

  if (!settings) return null;

  const saveKey = async (event: FormEvent) => {
    event.preventDefault();
    setSavingKey(true);
    try {
      await data.actions.setApiKey(key);
      setKey("");
      toast({ variant: "success", title: "API key saved", description: "Stored encrypted in Supabase Vault." });
    } catch (error) {
      toast({ variant: "error", title: "Could not save key", description: errorMessage(error) });
    } finally {
      setSavingKey(false);
    }
  };

  const sync = async () => {
    setSyncing(true);
    try {
      await data.actions.syncNow();
      toast({ variant: "info", title: "Sync requested", description: "Results appear within a few seconds." });
      setTimeout(() => void data.refresh(), 5000);
    } catch (error) {
      toast({ variant: "error", title: "Sync failed", description: errorMessage(error) });
    } finally {
      setSyncing(false);
    }
  };

  const ok = settings.lastSyncStatus === "ok";

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <SettingsForm key={`${settings.simEnabled}-${settings.realDataEnabled}-${settings.syncIntervalMinutes}`} settings={settings} actions={data.actions} />

      <section className="space-y-4 rounded-2xl border border-slate-800 bg-panel/80 p-4">
        <h3 className="text-sm font-bold text-white">CricketData.org connection</h3>
        <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-sm">
          <p className="flex items-center gap-2">
            {settings.hasApiKey ? <CheckCircle2 className="size-4 text-emerald-400" /> : <XCircle className="size-4 text-rose-400" />}
            {settings.hasApiKey ? "API key saved" : "No API key yet"}
          </p>
          <p className="mt-2 flex items-center gap-2 text-xs text-slate-400">
            Last sync:{" "}
            <span className={cn("font-semibold", ok ? "text-emerald-300" : settings.lastSyncStatus === "error" ? "text-rose-300" : "text-slate-300")}>
              {settings.lastSyncStatus ?? "never"}
            </span>
            {settings.lastSyncAt ? <span className="text-slate-500">· {new Date(settings.lastSyncAt).toLocaleString()}</span> : null}
          </p>
          {settings.lastSyncMessage ? <p className="mt-1 text-xs text-slate-500">{settings.lastSyncMessage}</p> : null}
          {settings.apiHitsLimit ? (
            <p className="mt-1 text-xs text-slate-500">
              API usage today: <span className="font-mono text-slate-300">{settings.apiHitsToday ?? 0}</span> / {settings.apiHitsLimit}
            </p>
          ) : null}
        </div>

        <form onSubmit={saveKey} className="space-y-2">
          <Field label={settings.hasApiKey ? "Replace API key" : "API key"} hint="Saved to Supabase Vault. It is never shown again or sent to browsers.">
            <Input value={key} onChange={(e) => setKey(e.target.value.trim())} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" autoComplete="off" className="font-mono" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="secondary" disabled={savingKey || key.length < 20}>
              {savingKey ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
              Save key
            </Button>
            <Button type="button" onClick={sync} disabled={syncing || !settings.hasApiKey}>
              {syncing ? <Loader2 className="size-4 animate-spin" /> : <CloudDownload className="size-4" />}
              Sync now
            </Button>
          </div>
        </form>

        <a
          href="https://cricketdata.org/signup.aspx"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:text-emerald-200"
        >
          Get a free API key at CricketData.org <ExternalLink className="size-3" />
        </a>
      </section>
    </div>
  );
}
