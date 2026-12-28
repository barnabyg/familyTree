const months =
  "JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER".split(
    " ",
  );

// Normalise only for comparison. Keep the export's spelling in every display.
export function calendarText(input: string) {
  return input
    .toUpperCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^(ABT|CAL|EST|BEF|AFT)\. /, "$1 ")
    .replace(/\b[A-Z]{4,}\b/g, (word) =>
      months.includes(word) || word === "SEPT" ? word.slice(0, 3) : word,
    )
    .replace(/^C\.? *(\d{3,4})$/, "ABT $1")
    .replace(/\b([A-Z]{3}) (\d{1,2}),? (\d{4})\b/g, (raw, m, d, y) =>
      abbreviations.includes(m) ? `${d} ${m} ${y}` : raw,
    )
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (raw, y, m, d) =>
      abbreviations[Number(m) - 1] ? `${d} ${abbreviations[Number(m) - 1]} ${y}` : raw,
    )
    .replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (original, a, b, year) => {
      const x = Number(a),
        y = Number(b);
      if (x !== y && x <= 12 && y <= 12) return original;
      const month = months[Math.min(x, y) - 1];
      return month ? `${Math.max(x, y)} ${month.slice(0, 3)} ${year}` : original;
    });
}

export const abbreviations = months.map((month) => month.slice(0, 3));
