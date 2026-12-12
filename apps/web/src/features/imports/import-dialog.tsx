'use client';

import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, TriangleAlert, Upload } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { FormError } from '@/features/auth/auth-card';
import { CLIENTS_QUERY_KEY } from '@/features/clients/types';
import { ApiError, apiPost } from '@/lib/api';
import { messages } from '@/messages/pt-BR';

const t = messages.imports;

export type ImportKind = 'clients' | 'requesters';

interface LineIssue {
  line: number;
  message: string;
}

export interface ImportResult {
  kind: ImportKind;
  total: number;
  created: number;
  errors: LineIssue[];
  warnings: LineIssue[];
}

/** H31: importar clientes ou requisitantes de CSV/XLSX, com relatório das linhas recusadas. */
export function ImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const fileId = useId();
  const [kind, setKind] = useState<ImportKind>('clients');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  const reset = () => {
    setFile(null);
    setError(null);
    setResult(null);
  };

  const close = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!file) {
      setError(t.chooseFile);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const body = new FormData();
      body.append('file', file);
      const imported = await apiPost<ImportResult>(`/v1/imports/${kind}`, body);
      setResult(imported);
      if (imported.created > 0)
        await queryClient.invalidateQueries({ queryKey: CLIENTS_QUERY_KEY });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : messages.common.errorTitle);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormDialog open={open} onOpenChange={close} title={t.title} description={t.description}>
      {result ? (
        <div className="flex flex-col gap-4">
          <p className="flex items-center gap-2 text-body-md text-on-surface" role="status">
            <CheckCircle2 size={18} aria-hidden className="text-primary" />
            {t.summary(result.created, result.total)}
          </p>
          <IssueList title={t.errorsTitle(result.errors.length)} issues={result.errors} />
          <IssueList title={t.warningsTitle} issues={result.warnings} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={reset}>
              {t.another}
            </Button>
            <Button onClick={() => close(false)}>{messages.common.close}</Button>
          </div>
        </div>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
          <SelectField
            label={t.kind}
            value={kind}
            onChange={(e) => setKind(e.target.value as ImportKind)}
            options={[
              { value: 'clients', label: t.kinds.clients },
              { value: 'requesters', label: t.kinds.requesters },
            ]}
          />
          <p className="rounded-control bg-surface-container p-3 text-body-sm text-on-surface-variant">
            <strong className="text-on-surface">{t.columnsTitle}: </strong>
            {t.columns[kind]}
          </p>
          <div className="flex flex-col gap-1">
            <label htmlFor={fileId} className="text-label-lg text-on-surface">
              {t.file}
            </label>
            <input
              id={fileId}
              type="file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="text-body-sm text-on-surface file:mr-3 file:rounded-control file:border file:border-outline-variant file:bg-surface-lowest file:px-3 file:py-2 file:text-label-lg"
            />
          </div>
          <FormError message={error} />
          <div className="flex justify-end">
            <Button type="submit" disabled={submitting} icon={<Upload size={16} aria-hidden />}>
              {submitting ? t.submitting : t.submit}
            </Button>
          </div>
        </form>
      )}
    </FormDialog>
  );
}

function IssueList({ title, issues }: { title: string; issues: LineIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-label-lg text-on-surface">
        <TriangleAlert size={16} aria-hidden className="text-warning" />
        {title}
      </h3>
      <ul className="max-h-60 overflow-y-auto rounded-control border border-outline-variant text-body-sm">
        {issues.map((issue) => (
          <li
            key={`${issue.line}-${issue.message}`}
            className="flex gap-3 border-b border-outline-variant px-3 py-2 last:border-b-0"
          >
            <span className="shrink-0 font-medium text-on-surface">{t.line(issue.line)}</span>
            <span className="text-on-surface-variant">{issue.message}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
