const normalizeSearchValue = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim();

export const matchesSearch = (record, query, fields) => {
  const normalizedQuery = normalizeSearchValue(query);

  if (!normalizedQuery) return true;

  return fields.some((field) =>
    normalizeSearchValue(record[field]).includes(normalizedQuery),
  );
};
