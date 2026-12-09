import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateFee, calculateTransferTotals } from '../src/fee.js';

describe('calculateFee', () => {
  it('returns the expected fees for all prompt test cases', () => {
    assert.equal(calculateFee(10.00), 2.00);
    assert.equal(calculateFee(50.00), 2.00);
    assert.equal(calculateFee(66.67), 2.00);
    assert.equal(calculateFee(100.00), 3.00);
    assert.equal(calculateFee(1000.00), 30.00);
  });

  it('rounds fractional cents properly to 2 decimal places', () => {
    // 75.00 * 0.03 = 2.25
    assert.equal(calculateFee(75.00), 2.25);
    // 66.83 * 0.03 = 2.0049 -> rounds to 2.00
    assert.equal(calculateFee(66.83), 2.00);
    // 66.84 * 0.03 = 2.0052 -> rounds to 2.01
    assert.equal(calculateFee(66.84), 2.01);
  });

  it('throws an error for amounts outside the $10.00 - $1,000.00 range', () => {
    assert.throws(() => calculateFee(9.99), RangeError);
    assert.throws(() => calculateFee(0), RangeError);
    assert.throws(() => calculateFee(-50), RangeError);
    assert.throws(() => calculateFee(1000.01), RangeError);
  });

  it('throws an error for invalid types or more than 2 decimal places', () => {
    assert.throws(() => calculateFee('100'), TypeError);
    assert.throws(() => calculateFee(NaN), TypeError);
    assert.throws(() => calculateFee(Infinity), TypeError);
    assert.throws(() => calculateFee(25.123), RangeError);
  });
});

describe('calculateTransferTotals', () => {
  it('returns exact amount, fee, and total breakdown', () => {
    assert.deepEqual(calculateTransferTotals(100.00), {
      amount: 100.00,
      fee: 3.00,
      total: 103.00,
    });
  });
});
