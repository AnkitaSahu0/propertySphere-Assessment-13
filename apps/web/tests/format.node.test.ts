import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatInr, formatPropertyType, formatRoleLabel } from '../src/lib/format';

describe('Frontend formatting helpers', () => {
  it('formats INR currency cleanly', () => {
    assert.equal(formatInr(68000), '₹68,000');
    assert.equal(formatInr(null), '₹0');
  });

  it('maps role and property labels cleanly without exposing internal identifiers', () => {
    assert.equal(formatRoleLabel('active_tenant'), 'Active Tenant');
    assert.equal(formatRoleLabel('facility_manager'), 'Facility Manager');
    assert.equal(formatPropertyType('studio_loft'), 'Design Loft');
  });
});
