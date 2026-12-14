import React, { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Download, Plus, Receipt, RotateCcw, Wallet, XCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { logSaasAudit, sqk } from '../../lib/saasData';
import { DataError, ilikeOr, PAGE_SIZE, rangeFor, unwrap } from '../../lib/postgrest';
import { PAYMENT_METHODS, TX_STATUS, formatDateTime, formatMoney, formatNumber, labelOf } from '../../lib/format';
import { exportCsv } from '../../lib/csv';
import { useDebounce } from '../../lib/hooks';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  KpiCard,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  SkeletonRows,
  Toolbar,
  useConfirm,
} from '../../components/ui';
import { useToast } from '../../components/Toast';
import type { SaasTransaction } from '../../types';

const OK = ['successful', 'completed'];

export const BillingPage: React.FC = () => {
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [method, setMethod] = useState('');
  const [currency, setCurrency] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const term = useDebounce(search);
  useEffect(() => setPage(1), [term, status, method, currency]);

  const build = (count = true) => {
    let q = supabase.from('saas_transactions').select('*, church:churches(id, name)', count ? { count: 'exact' } : undefined);
    const or = ilikeOr(['reference', 'customer_name', 'provider_tx_id'], term);
    if (or) q = q.or(or);
    if (status) q = q.eq('status', status);
    if (method) q = q.eq('payment_method', method);
    if (currency) q = q.eq('currency', currency);
    return q;
  };

  const list = useQuery({
    queryKey: [...sqk.transactions, { term, status, method, currency, page }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const [a, b] = rangeFor(page);
      const res = await build().order('created_at', { ascending: false }).range(a, b);
      if (res.error) throw new DataError(res.error.message, res.error.code);
      return { rows: (res.data ?? []) as SaasTransaction[], total: res.count ?? 0 };
    },
  });
  const totals = useQuery({
    queryKey: [...sqk.transactions, 'totals'],
    queryFn: async () => {
      const rows = unwrap(await supabase.from('saas_transactions').select('amount, currency, status').limit(20000)) as Pick<SaasTransaction, 'amount' | 'currency' | 'status'>[];
      const sum = (cur: string) => rows.filter((r) => OK.includes(r.status) && r.currency === cur).reduce((s, r) => s + Number(r.amount), 0);
      return {
        xof: sum('XOF'),
        eur: sum('EUR'),
        failed: rows.filter((r) => r.status === 'failed').length,
        pending: rows.filter((r) => ['pending', 'processing'].includes(r.status)).length,
        rate: rows.length ? Math.round((rows.filter((r) => OK.includes(r.status)).length / rows.length) * 100) : 0,
      };
    },
  });

  const setTxStatus = useMutation({
    mutationFn: async ({ t, next, reason }: { t: SaasTransaction; next: string; reason?: string }) => {
      const patch: Record<string, unknown> = { status: next };
      if (OK.includes(next)) patch.paid_at = new Date().toISOString();
      if (reason) patch.error_message = reason;
      const rows = unwrap(await supabase.from('saas_transactions').update(patch).eq('id', t.id).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Action refusée.', '42501');
      await logSaasAudit(`transaction.${next}`, 'saas_transaction', t.id, { reference: t.reference, reason }, next === 'refunded' ? 'warning' : 'info');
    },
    onSuccess: () => {
      toast.success('Transaction mise à jour.');
      qc.invalidateQueries({ queryKey: sqk.transactions });
      qc.invalidateQueries({ queryKey: sqk.metrics });
    },
    onError: (e) => toast.error(e),
  });

  const onExport = async () => {
    try {
      const rows = unwrap(await build(false).order('created_at', { ascending: false }).limit(20000)) as SaasTransaction[];
      exportCsv('transactions', rows, [
        { header: 'Date', value: (r) => r.created_at },
        { header: 'Référence', value: (r) => r.reference },
        { header: 'Église', value: (r) => r.church?.name },
        { header: 'Montant', value: (r) => r.amount },
        { header: 'Devise', value: (r) => r.currency },
        { header: 'Moyen', value: (r) => PAYMENT_METHODS[r.payment_method] ?? r.payment_method },
        { header: 'Prestataire', value: (r) => r.provider },
        { header: 'Statut', value: (r) => labelOf(TX_STATUS, r.status).label },
        { header: 'Payé le', value: (r) => r.paid_at },
      ]);
      await logSaasAudit('transactions.exported', 'saas_transaction', null, { count: rows.length });
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Commercial"
        title="Facturation & paiements"
        subtitle="Transactions Mobile Money, cartes et virements."
        actions={
          <>
            <Button variant="secondary" icon={<Download size={16} />} onClick={onExport}>
              Exporter CSV
            </Button>
            <Button icon={<Plus size={16} />} onClick={() => setCreating(true)}>
              Paiement manuel
            </Button>
          </>
        }
      />
      <div className="kpi-grid">
        <KpiCard label="Encaissé (XOF)" value={formatMoney(totals.data?.xof ?? 0, 'XOF')} icon={<Wallet size={18} />} loading={totals.isLoading} tone="success" />
        <KpiCard label="Encaissé (EUR)" value={formatMoney(totals.data?.eur ?? 0, 'EUR')} loading={totals.isLoading} tone="success" />
        <KpiCard label="Taux de réussite" value={`${totals.data?.rate ?? 0} %`} loading={totals.isLoading} />
        <KpiCard label="En attente" value={formatNumber(totals.data?.pending)} loading={totals.isLoading} tone="gold" />
        <KpiCard label="Échecs" value={formatNumber(totals.data?.failed)} loading={totals.isLoading} tone="danger" />
      </div>
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Référence, payeur…" />
        <Select
          label="Statut"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[{ value: '', label: 'Tous statuts' }, ...['pending', 'processing', 'successful', 'failed', 'refunded', 'cancelled'].map((s) => ({ value: s, label: labelOf(TX_STATUS, s).label }))]}
        />
        <Select label="Moyen" value={method} onChange={(e) => setMethod(e.target.value)} options={[{ value: '', label: 'Tous moyens' }, ...Object.entries(PAYMENT_METHODS).map(([value, label]) => ({ value, label }))]} />
        <Select
          label="Devise"
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
          options={[
            { value: '', label: 'Toutes devises' },
            { value: 'XOF', label: 'XOF' },
            { value: 'EUR', label: 'EUR' },
            { value: 'USD', label: 'USD' },
          ]}
        />
      </Toolbar>
      {list.isLoading ? (
        <SkeletonRows />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.rows.length ? (
        <EmptyState icon={<Receipt size={26} />} title="Aucune transaction" />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table responsive">
              <thead>
                <tr>
                  <th>Référence</th>
                  <th>Église</th>
                  <th>Montant</th>
                  <th>Moyen</th>
                  <th>Statut</th>
                  <th>Date</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((t) => (
                  <tr key={t.id}>
                    <td data-label="Référence">
                      <code>{t.reference}</code>
                      {t.error_message && <span className="cell-sub" style={{ display: 'block' }}>{t.error_message}</span>}
                    </td>
                    <td data-label="Église">{t.church?.name ?? '—'}</td>
                    <td data-label="Montant" className="nowrap">
                      <strong>{formatMoney(t.amount, t.currency)}</strong>
                    </td>
                    <td data-label="Moyen">
                      {PAYMENT_METHODS[t.payment_method] ?? t.payment_method}
                      <span className="cell-sub" style={{ display: 'block' }}>
                        {t.provider}
                      </span>
                    </td>
                    <td data-label="Statut">
                      <Badge tone={labelOf(TX_STATUS, t.status).tone}>{labelOf(TX_STATUS, t.status).label}</Badge>
                    </td>
                    <td data-label="Date" className="nowrap">
                      {formatDateTime(t.created_at)}
                    </td>
                    <td className="row-actions">
                      {OK.includes(t.status) && (
                        <IconButton
                          label="Marquer remboursé"
                          tone="danger"
                          onClick={async () => {
                            const { confirmed, reason } = await confirm({
                              title: 'Marquer comme remboursé ?',
                              message: `Le paiement ${t.reference} (${formatMoney(t.amount, t.currency)}) sera marqué remboursé. Le remboursement réel doit être effectué chez le prestataire.`,
                              confirmLabel: 'Marquer remboursé',
                              withReason: { label: 'Motif', required: true },
                            });
                            if (confirmed) setTxStatus.mutate({ t, next: 'refunded', reason });
                          }}
                        >
                          <RotateCcw size={16} />
                        </IconButton>
                      )}
                      {['pending', 'processing'].includes(t.status) && (
                        <IconButton
                          label="Annuler"
                          tone="danger"
                          onClick={async () => {
                            const { confirmed } = await confirm({ title: 'Annuler ce paiement en attente ?', message: t.reference, confirmLabel: 'Annuler le paiement' });
                            if (confirmed) setTxStatus.mutate({ t, next: 'cancelled' });
                          }}
                        >
                          <XCircle size={16} />
                        </IconButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={list.data.total} onChange={setPage} />
        </>
      )}
      {creating && <ManualPaymentModal onClose={() => setCreating(false)} />}
    </>
  );
};

const schema = z.object({
  church_id: z.string().min(1, 'Choisissez une église.'),
  amount: z.coerce.number().positive('Montant invalide.'),
  currency: z.enum(['XOF', 'EUR', 'USD']),
  payment_method: z.enum(['bank_transfer', 'cash', 'wave', 'orange_money', 'mtn_momo', 'moov_money', 'card', 'other']),
  customer_name: z.string().trim().max(255).optional(),
  note: z.string().trim().max(500).optional(),
});

const ManualPaymentModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const toast = useToast();
  const qc = useQueryClient();
  const churches = useQuery({ queryKey: [...sqk.churchOptions, 'billing'], queryFn: async () =>
    unwrap(await supabase.rpc('billing_church_options')) as { id: string; name: string }[] });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { church_id: '', amount: 0, currency: 'XOF', payment_method: 'bank_transfer', customer_name: '', note: '' },
  });
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof schema>) => {
      const sub = await supabase.from('saas_subscriptions').select('id').eq('church_id', v.church_id).order('created_at', { ascending: false }).limit(1);
      const ref = `MAN-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
      const row = unwrap(
        await supabase
          .from('saas_transactions')
          .insert({
            reference: ref,
            church_id: v.church_id,
            subscription_id: (sub.data ?? [])[0]?.id ?? null,
            amount: v.amount,
            currency: v.currency,
            payment_method: v.payment_method,
            provider: 'manual',
            status: 'successful',
            paid_at: new Date().toISOString(),
            customer_name: v.customer_name || null,
            metadata: v.note ? { note: v.note } : {},
          })
          .select('id')
          .single(),
      ) as { id: string };
      await logSaasAudit('transaction.manual_created', 'saas_transaction', row.id, { reference: ref, amount: v.amount, currency: v.currency }, 'warning');
    },
    onSuccess: () => {
      toast.success('Paiement manuel enregistré.');
      qc.invalidateQueries({ queryKey: sqk.transactions });
      qc.invalidateQueries({ queryKey: sqk.metrics });
      onClose();
    },
    onError: (e) => toast.error(e),
  });
  const errors = form.formState.errors;
  return (
    <Modal
      open
      onClose={onClose}
      title="Enregistrer un paiement manuel"
      description="Pour un virement ou un paiement en espèces déjà reçu."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="pay-form" loading={m.isPending}>
            Enregistrer
          </Button>
        </>
      }
    >
      <form id="pay-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        <Field label="Église" htmlFor="pay-church" required error={errors.church_id?.message}>
          <select id="pay-church" className="input" {...form.register('church_id')}>
            <option value="">Choisir…</option>
            {(churches.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid-2">
          <Field label="Montant" htmlFor="pay-amount" required error={errors.amount?.message}>
            <input id="pay-amount" type="number" min={0} step="0.01" className="input" {...form.register('amount')} />
          </Field>
          <Field label="Devise" htmlFor="pay-cur">
            <select id="pay-cur" className="input" {...form.register('currency')}>
              <option value="XOF">XOF</option>
              <option value="EUR">EUR</option>
              <option value="USD">USD</option>
            </select>
          </Field>
        </div>
        <Field label="Moyen de paiement" htmlFor="pay-method">
          <select id="pay-method" className="input" {...form.register('payment_method')}>
            {['bank_transfer', 'cash', 'wave', 'orange_money', 'mtn_momo', 'moov_money', 'card', 'other'].map((k) => (
              <option key={k} value={k}>
                {PAYMENT_METHODS[k]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Payeur" htmlFor="pay-name">
          <input id="pay-name" className="input" {...form.register('customer_name')} />
        </Field>
        <Field label="Note interne" htmlFor="pay-note">
          <textarea id="pay-note" className="input" rows={2} {...form.register('note')} />
        </Field>
      </form>
    </Modal>
  );
};
