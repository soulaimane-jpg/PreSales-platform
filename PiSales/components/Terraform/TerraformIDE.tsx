'use client';

// Terraform "IDE" tab: a Monaco-based viewer/editor over the auto-generated,
// GCP best-practice Terraform for the current architecture. The architecture is
// the source of truth — manual edits are allowed, auto-saved to localStorage,
// and restored on reload; Regenerate overwrites them (showing a diff first when
// there are unsaved edits).

import React, { useMemo, useState } from 'react';
import Editor, { DiffEditor } from '@monaco-editor/react';
import PizZip from 'pizzip';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  RefreshCw,
  Settings2,
  X,
} from 'lucide-react';

import { useTerraform } from '@/hooks/useTerraform';
import type { TfArchEdge, TfArchNode } from '@/lib/terraform/types';
import { registerHcl, languageForFile } from './registerHcl';

interface TerraformIDEProps {
  nodes: TfArchNode[];
  edges: TfArchEdge[];
}

/** Cheap structural check (balanced brackets) to flag obvious breakage. */
function quickLint(content: string): string[] {
  const pairs: Record<string, string> = { '}': '{', ']': '[', ')': '(' };
  const stack: string[] = [];
  let inStr = false;
  let prev = '';
  for (const ch of content) {
    if (inStr) {
      if (ch === '"' && prev !== '\\') inStr = false;
    } else if (ch === '"') {
      inStr = true;
    } else if (ch === '{' || ch === '[' || ch === '(') {
      stack.push(ch);
    } else if (ch === '}' || ch === ']' || ch === ')') {
      if (stack.pop() !== pairs[ch]) return ['Unbalanced brackets'];
    }
    prev = ch;
  }
  const issues: string[] = [];
  if (stack.length) issues.push('Unclosed block(s)');
  if (inStr) issues.push('Unterminated string');
  return issues;
}

const ENVIRONMENTS = ['dev', 'staging', 'prod'];

export default function TerraformIDE({ nodes, edges }: TerraformIDEProps) {
  const tf = useTerraform(nodes, edges);
  const [showSettings, setShowSettings] = useState(false);
  const [showDiff, setShowDiff] = useState(false);

  const active = tf.files.find((f) => f.name === tf.activeFileName);
  const freshActive = tf.freshFiles.find((f) => f.name === tf.activeFileName);
  const issues = useMemo(
    () => (active && active.language === 'hcl' ? quickLint(active.content) : []),
    [active],
  );

  const isFileModified = (name: string): boolean => {
    const cur = tf.files.find((f) => f.name === name)?.content;
    const fresh = tf.freshFiles.find((f) => f.name === name)?.content;
    return cur !== undefined && fresh !== undefined && cur !== fresh;
  };

  const handleRegenerate = () => {
    if (tf.dirty) {
      setShowDiff(true);
      return;
    }
    tf.regenerate();
    toast.success('Terraform regenerated from architecture');
  };

  const applyRegenerate = () => {
    tf.regenerate();
    setShowDiff(false);
    toast.success('Regenerated — manual edits replaced');
  };

  const handleCopy = async () => {
    if (!active) return;
    try {
      await navigator.clipboard.writeText(active.content);
      toast.success(`Copied ${active.name}`);
    } catch {
      toast.error('Copy failed');
    }
  };

  const handleDownload = () => {
    try {
      const zip = new PizZip();
      const root = `terraform-${tf.options.namePrefix || 'app'}-${tf.options.environment || 'dev'}`;
      tf.files.forEach((f) => zip.file(`${root}/${f.name}`, f.content));
      const blob = zip.generate({ type: 'blob', compression: 'DEFLATE' });
      const url = URL.createObjectURL(blob as Blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${root}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Downloaded terraform.zip');
    } catch {
      toast.error('Download failed');
    }
  };

  if (nodes.length === 0) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#1e1e1e] text-zinc-400">
        <FileCode2 className="h-10 w-10 text-zinc-600" />
        <p className="text-sm">Design an architecture first — Terraform generates automatically.</p>
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#1e1e1e] text-zinc-200">
      {/* Toolbar */}
      <div className="flex items-center gap-2 border-b border-zinc-800 bg-zinc-900/90 px-3 py-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
          <FileCode2 className="h-4 w-4 text-orange-400" /> Terraform
        </span>
        <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300">
          {tf.stats.mapped} resource group{tf.stats.mapped === 1 ? '' : 's'}
        </span>
        {tf.stats.unmapped > 0 && (
          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] text-amber-300">
            {tf.stats.unmapped} need manual work
          </span>
        )}
        {tf.dirty && (
          <span
            className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${
              tf.saveState === 'saving'
                ? 'bg-amber-500/20 text-amber-300'
                : 'bg-emerald-500/20 text-emerald-300'
            }`}
          >
            {tf.saveState === 'saving' ? (
              'Saving\u2026'
            ) : (
              <>
                <Check className="h-3 w-3" /> Saved
              </>
            )}
          </span>
        )}

        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={() => setShowSettings((s) => !s)}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs transition ${showSettings ? 'bg-orange-500/20 text-orange-300' : 'text-zinc-300 hover:bg-zinc-800'}`}
            title="Generation settings"
          >
            <Settings2 className="h-3.5 w-3.5" /> Settings
          </button>
          <button
            onClick={handleRegenerate}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-zinc-300 transition hover:bg-zinc-800"
            title="Regenerate from architecture (source of truth)"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Regenerate
          </button>
          <button
            onClick={handleCopy}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-zinc-300 transition hover:bg-zinc-800"
            title="Copy active file"
          >
            <Copy className="h-3.5 w-3.5" /> Copy
          </button>
          <button
            onClick={handleDownload}
            className="flex items-center gap-1 rounded-md bg-orange-500 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-orange-600"
            title="Download all files as .zip"
          >
            <Download className="h-3.5 w-3.5" /> Download
          </button>
        </div>
      </div>

      {/* Settings */}
      {showSettings && (
        <div className="grid grid-cols-2 gap-2 border-b border-zinc-800 bg-zinc-900/40 px-3 py-2.5 md:grid-cols-4">
          <LabeledInput label="Project ID" value={tf.options.projectId || ''} placeholder="my-gcp-project" onChange={(v) => tf.setOptions({ projectId: v })} />
          <LabeledInput label="Region" value={tf.options.region || ''} placeholder="us-central1" onChange={(v) => tf.setOptions({ region: v })} />
          <LabeledInput label="Name prefix" value={tf.options.namePrefix || ''} placeholder="app" onChange={(v) => tf.setOptions({ namePrefix: v })} />
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-zinc-400">Environment</label>
            <select
              value={tf.options.environment || 'dev'}
              onChange={(e) => tf.setOptions({ environment: e.target.value })}
              className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200 focus:border-orange-500 focus:outline-none"
            >
              {ENVIRONMENTS.map((env) => (
                <option key={env} value={env}>{env}</option>
              ))}
            </select>
          </div>
          <LabeledInput label="Domain (DNS / AD)" value={tf.options.domain || ''} placeholder="example.com" onChange={(v) => tf.setOptions({ domain: v })} />
          <LabeledInput label="State bucket (GCS)" value={tf.options.stateBucket || ''} placeholder="my-tfstate" onChange={(v) => tf.setOptions({ stateBucket: v })} />
          <LabeledInput label="Zone" value={tf.options.zone || ''} placeholder="us-central1-a" onChange={(v) => tf.setOptions({ zone: v })} />
        </div>
      )}

      {/* Out-of-date banner */}
      {tf.outOfDate && (
        <div className="flex items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>The architecture changed after you edited the Terraform. Regenerate to sync (your manual edits will be replaced).</span>
          <button onClick={handleRegenerate} className="ml-auto rounded-md bg-amber-500/20 px-2 py-1 font-medium text-amber-100 hover:bg-amber-500/30">
            Review &amp; Regenerate
          </button>
        </div>
      )}

      {/* Body: explorer + editor */}
      <div className="flex min-h-0 flex-1">
        <aside className="w-52 shrink-0 overflow-y-auto border-r border-zinc-800 bg-zinc-950/60 py-2">
          <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Files</p>
          {tf.files.map((f) => {
            const isActive = f.name === tf.activeFileName;
            const Icon = f.language === 'markdown' ? FileText : FileCode2;
            return (
              <button
                key={f.name}
                onClick={() => tf.setActiveFileName(f.name)}
                className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] transition ${isActive ? 'bg-orange-500/15 text-orange-200' : 'text-zinc-300 hover:bg-zinc-900'}`}
              >
                <Icon className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-orange-400' : 'text-slate-500'}`} />
                <span className="truncate">{f.name}</span>
                {isFileModified(f.name) && <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-pink-400" title="modified" />}
              </button>
            );
          })}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Status strip */}
          <div className="flex items-center gap-2 border-b border-zinc-800 bg-zinc-900/40 px-3 py-1 text-[11px]">
            <span className="text-zinc-400">{tf.activeFileName}</span>
            {active?.language === 'hcl' && (
              issues.length === 0 ? (
                <span className="flex items-center gap-1 text-emerald-400"><Check className="h-3 w-3" /> looks valid</span>
              ) : (
                <span className="flex items-center gap-1 text-rose-400"><AlertTriangle className="h-3 w-3" /> {issues.join(', ')}</span>
              )
            )}
            <span className="ml-auto text-zinc-500">Architecture is the source of truth</span>
          </div>

          <div className="min-h-0 flex-1">
            <Editor
              path={tf.activeFileName}
              language={languageForFile(tf.activeFileName)}
              value={active?.content ?? ''}
              theme="hcl-dark"
              beforeMount={registerHcl}
              onChange={(val) => tf.updateFileContent(tf.activeFileName, val ?? '')}
              onMount={(editor, monaco) => {
                editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
                  tf.flushSave();
                  toast.success('Saved');
                });
              }}
              options={{
                fontSize: 13,
                minimap: { enabled: true, maxColumn: 80 },
                scrollBeyondLastLine: false,
                tabSize: 2,
                automaticLayout: true,
                wordWrap: languageForFile(tf.activeFileName) === 'markdown' ? 'on' : 'off',
                renderWhitespace: 'none',
                smoothScrolling: true,
                padding: { top: 10 },
              }}
            />
          </div>

          {/* Warnings footer */}
          {tf.warnings.length > 0 && (
            <div className="max-h-24 overflow-y-auto border-t border-zinc-800 bg-zinc-900/40 px-3 py-1.5 text-[11px] text-amber-300/90">
              {tf.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Regenerate diff modal */}
      {showDiff && (
        <div className="absolute inset-0 z-50 flex flex-col bg-slate-950/95 p-4">
          <div className="mb-3 flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-orange-400" />
            <h3 className="text-sm font-semibold text-slate-100">Regenerate {tf.activeFileName}</h3>
            <span className="text-xs text-slate-400">Left: your edits · Right: regenerated from architecture</span>
            <button onClick={() => setShowDiff(false)} className="ml-auto rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden rounded-lg border border-slate-700">
            <DiffEditor
              original={active?.content ?? ''}
              modified={freshActive?.content ?? ''}
              language={languageForFile(tf.activeFileName)}
              theme="hcl-dark"
              beforeMount={registerHcl}
              options={{ readOnly: true, renderSideBySide: true, fontSize: 12, automaticLayout: true, minimap: { enabled: false } }}
            />
          </div>
          <div className="mt-3 flex items-center justify-end gap-2">
            <button onClick={() => setShowDiff(false)} className="rounded-md px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800">
              Keep my edits
            </button>
            <button onClick={applyRegenerate} className="rounded-md bg-orange-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-orange-600">
              Replace all with regenerated
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function LabeledInput({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[11px] font-medium text-zinc-400">{label}</label>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none"
      />
    </div>
  );
}
