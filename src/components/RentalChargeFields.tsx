import React from 'react';
import { CHARGE_KINDS, type ChargeKind } from '../lib/rentalPayment';

export interface ChargeDraft { kind: ChargeKind; description: string; amount: string }
export const emptyCharge = (kind: ChargeKind = 'damage'): ChargeDraft => ({ kind, description: '', amount: '' });

/**
 * The three fields of an after-hire charge: what it's for, what happened, and the amount. Used at manual check-in
 * and on a reservation in Listings. Styling comes from the screen it sits in.
 */
export default function RentalChargeFields({ value, onChange, currency, inputClass, labelClass, showAmount = true, idPrefix }: {
  value: ChargeDraft;
  onChange: (next: ChargeDraft) => void;
  currency?: string;
  inputClass: string;
  labelClass: string;
  /** Off when there's no reservation to charge: the damage is still logged on the item's history. */
  showAmount?: boolean;
  idPrefix: string;
}) {
  return (
    <div style={{ display: 'grid', gap: '.625rem' }}>
      <div style={{ display: 'grid', gap: '.25rem' }}>
        <label className={labelClass} htmlFor={`${idPrefix}-kind`}>Charge for</label>
        <select id={`${idPrefix}-kind`} className={inputClass} value={value.kind} onChange={(e) => onChange({ ...value, kind: e.target.value as ChargeKind })}>
          {CHARGE_KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
      </div>
      <div style={{ display: 'grid', gap: '.25rem' }}>
        <label className={labelClass} htmlFor={`${idPrefix}-desc`}>What happened</label>
        <input
          id={`${idPrefix}-desc`} className={inputClass} type="text" maxLength={300}
          placeholder={value.kind === 'late' ? 'e.g. Returned 2 days late' : value.kind === 'missing' ? 'e.g. Battery charger not returned' : 'e.g. Cracked LCD screen'}
          value={value.description} onChange={(e) => onChange({ ...value, description: e.target.value })}
        />
      </div>
      {showAmount && (
        <div style={{ display: 'grid', gap: '.25rem' }}>
          <label className={labelClass} htmlFor={`${idPrefix}-amount`}>Amount{currency ? ` (${currency})` : ''}</label>
          <input
            id={`${idPrefix}-amount`} className={inputClass} type="number" inputMode="decimal" min="0.01" step="0.01"
            placeholder="0.00" value={value.amount} onChange={(e) => onChange({ ...value, amount: e.target.value })}
          />
        </div>
      )}
    </div>
  );
}
