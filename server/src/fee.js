export const MIN_AMOUNT = 10.00;
export const MAX_AMOUNT = 1000.00;
export const FEE_RATE = 0.03;
export const MIN_FEE = 2.00;

/** 
 * Calculates the Wiremit transfer fee and total for a given USD amount
 * Business rules:
 *  - Amount must be between $10.00 and $1,000.00
 *  - Fee is 3% of the amount, with a minimum fee of $2.00
 *  - Rounded to 2 decimal places.
 * 
 * @param {number} amount - Transfer amount in USD
 * @returns {number} Fee in USD rounded to 2 decimal places 
 */

export function calculateFee(amount) {
    if (typeof amount !== "number" || Number.isNaN(amount) || !Number.isFinite(amount)) {
        throw new TypeError('Amount must be a valid number.')
    }

    if (amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
        throw new RangeError(`Amount must be between $${MIN_AMOUNT.toFixed(2)} and $${MAX_AMOUNT.toFixed(2)}`)
    }

    // Ensure amount has at most 2 decimal places
    const amountInCents = Math.round(amount * 100);
    if (Math.abs(amount * 100 - amountInCents) > 1e-6) {
        throw new RangeError('Amount cannot have more than 2 decimal places.');
    }

    // Calculate 3% in cents and round to the nearest cent
    const percentageFeeCents = Math.round(amountInCents * FEE_RATE);
    const minFeeCents = MIN_FEE * 100

    const finalFeeCents = Math.max(minFeeCents, percentageFeeCents);
    return finalFeeCents / 100
}

/** 
 * Helper to return the full transfer breakdown (amount, fee, total)
 */
export function calculateTransferTotals(amount) {
    const fee = calculateFee(amount);
    const total = Math.round((amount + fee) * 100 / 100);
    return { amount, fee, total }
}