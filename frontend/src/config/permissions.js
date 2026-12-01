// Mantenha em sincronia com os middlewares em backend/routes (authorizedSectors, isManager, isAdmin).
// O backend é a barreira real; aqui só controlamos a experiência (menu, rotas e botões).
// Regra de acesso: { sectors?: string[], manager?: boolean, adminOnly?: boolean }.
// Sem regra, o acesso é livre. Todas as condições da regra precisam ser atendidas.
export const ACCESS = {
  bom: { sectors: ["Suporte & Operações", "Logística", "Compras", "Direção"] },
  // Criar, editar e excluir cadastros (isManager + authorizedSectors("Suporte & Operações")).
  write: { manager: true, sectors: ["Suporte & Operações"] },
  adminOnly: { adminOnly: true },
};

export function canAccess(user, rule) {
  if (!rule) return true;
  if (!user) return false;
  if (user.admin === true) return true;
  if (rule.adminOnly) return false;
  if (rule.manager && user.manager !== true) return false;
  if (rule.sectors && !rule.sectors.includes(user.sector)) return false;
  return true;
}
