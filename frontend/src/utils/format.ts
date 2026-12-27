export const price = (amount: number) => '₹' + amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })
