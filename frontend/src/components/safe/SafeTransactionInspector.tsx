import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Code2, Copy, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { cn } from '../../lib/utils';
import type { SafeTransactionDetails } from '../../lib/safeTxDecode';
import { contractLabelForAddress } from '../../lib/safeTxDecode';

function truncateHex(value: string, head = 18, tail = 14): string {
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

function ParamRow({ name, type, value }: { name: string; type: string; value: string }) {
  const isLong = value.startsWith('0x') && value.length > 42;
  return (
    <div className="grid grid-cols-1 gap-1 border-t border-[var(--color-border-light)] py-2.5 sm:grid-cols-[minmax(7rem,9rem)_1fr] sm:gap-3">
      <div className="text-[11px] font-semibold text-[var(--color-text-tertiary)]">
        {name}
        {type ? <span className="font-normal"> {type}</span> : null}
      </div>
      <div
        className={cn(
          'text-[11px] font-mono text-[var(--color-text-primary)] break-all',
          isLong && 'text-[10px] leading-relaxed'
        )}
        title={value}
      >
        {isLong ? truncateHex(value, 22, 18) : value}
      </div>
    </div>
  );
}

function ActionCard({
  action,
  expanded,
  onToggle,
  chainId,
}: {
  action: SafeTransactionDetails['actions'][number];
  expanded: boolean;
  onToggle: () => void;
  chainId: number;
}) {
  const copyCalldata = async () => {
    try {
      await navigator.clipboard.writeText(action.calldata);
      toast.success('Action calldata copied');
    } catch {
      toast.error('Copy failed');
    }
  };

  return (
    <div className="border border-[var(--color-border-light)] bg-[var(--color-bg-white)]">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-[var(--color-bg-light)]/80 transition-colors"
        aria-expanded={expanded}
      >
        <Code2 className="h-4 w-4 shrink-0 text-[var(--color-text-tertiary)]" />
        <span className="text-xs font-bold text-[var(--color-text-primary)] tabular-nums">{action.index}</span>
        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-[var(--color-text-primary)]">
          {action.title}
        </span>
        {expanded ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-[var(--color-text-tertiary)]" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-[var(--color-text-tertiary)]" />
        )}
      </button>
      {expanded ? (
        <div className="border-t border-[var(--color-border-light)] px-3 pb-3 pt-2 space-y-2">
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {action.operation === 'delegateCall' ? 'Delegate call' : 'Call'}{' '}
            <span className="font-semibold text-[var(--color-text-primary)]">
              {action.functionName ?? 'contract'}
            </span>{' '}
            on <span className="font-mono text-[var(--color-text-primary)]">{action.contractLabel}</span>
            {action.value > 0n ? (
              <>
                {' '}
                · value <span className="font-mono">{action.value.toString()}</span>
              </>
            ) : null}
          </p>
          <p className="text-[10px] font-mono text-[var(--color-text-tertiary)] break-all">{action.to}</p>
          {action.params.length > 0 ? (
            <div className="rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-light)]/60 px-3">
              {action.params.map((p) => (
                <ParamRow key={`${p.name}-${p.type}`} name={p.name} type={p.type} value={p.value} />
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-[var(--color-text-tertiary)]">No decoded parameters for this call.</p>
          )}
          <button
            type="button"
            onClick={() => void copyCalldata()}
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--color-primary)] hover:underline"
          >
            <Copy className="h-3 w-3" /> Copy action calldata
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function SafeTransactionInspector({
  details,
  chainId,
  loading,
  className,
}: {
  details: SafeTransactionDetails | null | undefined;
  chainId: number;
  loading?: boolean;
  className?: string;
}) {
  const [expandedActions, setExpandedActions] = useState<Set<number>>(() => new Set([1]));
  const [metaExpanded, setMetaExpanded] = useState(true);
  const [rawExpanded, setRawExpanded] = useState(false);

  useEffect(() => {
    if (!details?.actions.length) return;
    setExpandedActions(new Set(details.actions.map((a) => a.index)));
  }, [details?.safeTxHash]);

  const actionCount = details?.actions.length ?? 0;

  const expandAll = () => {
    if (!details) return;
    setExpandedActions(new Set(details.actions.map((a) => a.index)));
  };

  const collapseAll = () => setExpandedActions(new Set());

  const copyRaw = async () => {
    if (!details?.data) return;
    try {
      await navigator.clipboard.writeText(details.data);
      toast.success('Calldata copied');
    } catch {
      toast.error('Copy failed');
    }
  };

  const metaRows = useMemo(() => {
    if (!details) return [];
    return [
      { label: 'To', value: `${contractLabelForAddress(details.to, chainId)} · ${details.to}` },
      { label: 'Value', value: details.value.toString() },
      { label: 'Operation', value: `${details.operation} (${details.operationLabel})` },
      { label: 'Nonce', value: details.nonce },
      { label: 'SafeTxGas', value: details.safeTxGas },
      { label: 'BaseGas', value: details.baseGas },
      { label: 'GasPrice', value: details.gasPrice },
      { label: 'Gas token', value: details.gasToken },
      { label: 'Refund receiver', value: details.refundReceiver },
    ];
  }, [details, chainId]);

  if (loading) {
    return (
      <div
        className={cn(
          'flex items-center gap-2 rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-3 py-4 text-xs text-[var(--color-text-secondary)]',
          className
        )}
      >
        <Loader2 className="h-4 w-4 animate-spin text-[var(--color-primary)]" />
        Loading transaction details…
      </div>
    );
  }

  if (!details) {
    return (
      <p className={cn('text-xs text-[var(--color-text-secondary)]', className)}>
        Enter a valid Safe tx hash to load decoded actions from the Transaction Service.
      </p>
    );
  }

  return (
    <div className={cn('space-y-3', className)}>
      {details.isBatch || actionCount > 1 ? (
        <div className="rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-light)]/50">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-light)] px-3 py-2">
            <p className="text-xs font-bold text-[var(--color-text-primary)]">
              All actions
              <span className="ml-2 font-normal text-[var(--color-text-secondary)]">
                {actionCount} {actionCount === 1 ? 'action' : 'actions'}
              </span>
            </p>
            <div className="flex gap-2 text-[10px] font-semibold">
              <button type="button" className="text-[var(--color-primary)] hover:underline" onClick={expandAll}>
                Expand all
              </button>
              <button type="button" className="text-[var(--color-primary)] hover:underline" onClick={collapseAll}>
                Collapse all
              </button>
            </div>
          </div>
          <div className="divide-y divide-[var(--color-border-light)]">
            {details.actions.map((action) => (
              <ActionCard
                key={action.index}
                action={action}
                chainId={chainId}
                expanded={expandedActions.has(action.index)}
                onToggle={() => {
                  setExpandedActions((prev) => {
                    const next = new Set(prev);
                    if (next.has(action.index)) next.delete(action.index);
                    else next.add(action.index);
                    return next;
                  });
                }}
              />
            ))}
          </div>
        </div>
      ) : (
        details.actions.map((action) => (
          <ActionCard
            key={action.index}
            action={action}
            chainId={chainId}
            expanded={expandedActions.has(action.index)}
            onToggle={() => {
              setExpandedActions((prev) => {
                const next = new Set(prev);
                if (next.has(action.index)) next.delete(action.index);
                else next.add(action.index);
                return next;
              });
            }}
          />
        ))
      )}

      <div className="rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)]">
        <button
          type="button"
          onClick={() => setMetaExpanded((e) => !e)}
          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-[var(--color-bg-light)]/80"
        >
          <span className="text-xs font-bold text-[var(--color-text-primary)]">Transaction details</span>
          {metaExpanded ? (
            <ChevronUp className="h-4 w-4 text-[var(--color-text-tertiary)]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--color-text-tertiary)]" />
          )}
        </button>
        {metaExpanded ? (
          <div className="border-t border-[var(--color-border-light)] px-3 pb-3">
            {metaRows.map((row) => (
              <ParamRow key={row.label} name={row.label} type="" value={row.value} />
            ))}
          </div>
        ) : null}
      </div>

      <div className="rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)]">
        <button
          type="button"
          onClick={() => setRawExpanded((e) => !e)}
          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-[var(--color-bg-light)]/80"
        >
          <span className="text-xs font-bold text-[var(--color-text-primary)]">Raw calldata</span>
          <span className="flex items-center gap-2 text-[10px] font-semibold text-[var(--color-primary)]">
            {rawExpanded ? 'Hide' : 'Show'}
            {rawExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </span>
        </button>
        {rawExpanded ? (
          <div className="border-t border-[var(--color-border-light)] p-3 space-y-2">
            <button
              type="button"
              onClick={() => void copyRaw()}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--color-primary)] hover:underline"
            >
              <Copy className="h-3 w-3" /> Copy full calldata
            </button>
            <pre className="max-h-48 overflow-auto text-[10px] font-mono text-[var(--color-text-primary)] whitespace-pre-wrap break-all bg-[var(--color-bg-light)] p-2 border border-[var(--color-border-light)]">
              {details.data}
            </pre>
          </div>
        ) : null}
      </div>
    </div>
  );
}
