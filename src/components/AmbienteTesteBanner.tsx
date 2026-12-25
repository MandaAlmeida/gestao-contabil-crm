// Indica se o sistema está rodando como ambiente de teste (sem banco e sem login).
// O aviso visual fica na barra superior (Topbar).
export const isAmbienteTeste = import.meta.env.VITE_AMBIENTE_TESTE !== "false";
