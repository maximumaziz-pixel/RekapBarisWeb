function nextReceiptNumber(existingReceiptNumbers, prefix) {
  let highestSequence = 0n;

  for (const receiptNumber of existingReceiptNumbers) {
    if (typeof receiptNumber !== "string" || !receiptNumber.startsWith(prefix)) continue;
    const sequence = receiptNumber.slice(prefix.length);
    if (!/^\d+$/.test(sequence)) continue;
    const numericSequence = BigInt(sequence);
    if (numericSequence > highestSequence) highestSequence = numericSequence;
  }

  return `${prefix}${(highestSequence + 1n).toString().padStart(6, "0")}`;
}

function isReceiptNumberUniqueViolation(error) {
  if (error?.code !== "P2002") return false;

  const targets = [error.meta?.target, error.meta?.constraint].flat();
  return targets.some((target) => typeof target === "string"
    && target.toLowerCase().includes("receiptNumber".toLowerCase()));
}

module.exports = { isReceiptNumberUniqueViolation, nextReceiptNumber };
