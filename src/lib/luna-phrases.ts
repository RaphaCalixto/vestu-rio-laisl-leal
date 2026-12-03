export type LunaMood = "building" | "saved" | "stylist" | "closet";

export const LUNA_PHOTOS = [
  "/mascot/luna-1.jpg",
  "/mascot/luna-2.jpg",
  "/mascot/luna-3.jpg",
] as const;

export const LUNA_PHRASES: Record<LunaMood, string[]> = {
  building: [
    "Tá linda, Mamãee! 💖",
    "Vai pra onde linda desse jeito?",
    "Aproveita o passeio e traz sachê! 🐟",
    "Miau! Essa combinação ficou um escândalo de perfeita!",
    "Eu aprovei com as quatro patinhas! 🐾",
    "Mamãe tá servindo muito look hoje, socorro!",
    "Se for sair, não esquece do meu petisco na volta!",
    "Esse look merece foto no espelho comigo no fundo!",
    "Uau, tá parecendo capa de revista da Barbie! ✨",
    "Posso ir dentro da bolsa? Prometo que fico quietinha!",
    "Aprovadíssimo! Só falta um carinho atrás da minha orelha.",
    "Mamãe, quem é essa musa na tela?! Ah, é você!! 😍",
    "Miau! Essa peça combinou demais com seu sorriso!",
    "Vou até dar uma volta no tapete pra comemorar esse look!",
    "Se alguém olhar torto pro seu look, eu arranho! 😼",
    "Look montado com sucesso! Agora libera o sachê de salmão?",
    "Tô aqui vigiando da cama... e tá 10/10!",
    "Atenção: nível de beleza da Mamãe ultrapassou o limite! 🚨",
    "Esse visu pede um jantar chique... e sobra de franguinho pra mim!",
    "Que chique! Só não deixa cair pelo branco na roupa, hein 😂",
    "Miau! Dá até vontade de ronronar vendo esse estilo!",
    "Você nasceu pra brilhar com esse look, Mamãee! ✨",
    "Mais uma peça e já pode ir desfilar em Paris!",
    "Tô de olho verde brilhando só de admirar esse outfit!",
  ],
  saved: [
    "Look salvo! Esse vai entrar pra história do closet! 🏆",
    "Guardei com todo carinho... agora cadê meu sachê de recompensa?",
    "Miau! Mais um look icônico salvo no Lookbook da Mamãe! 💕",
    "Salvo! Já pode usar esse pra arrasar corações!",
    "Lookbook atualizado! A gata aqui tem a mãe mais estilosa do mundo!",
    "Esse look salvo tá tão perfeito que até esqueci de pedir ração (mentira, quero sim)!",
    "Anotado nas minhas patinhas! Ficou impecável, Mamãe!",
    "Look salvo com selo Luna de Qualidade Felina! 🐾✨",
    "Prontinho! Quando for usar esse look, tira mil fotos!",
    "Uau! Esse merece prêmio de melhor produção da semana!",
  ],
  stylist: [
    "Ooh, pedindo conselho pra IA? Mas lembra que EU sou a chefe do estilo aqui! 😼",
    "Se a Stylist sugerir look de passeio, já inclui parada no pet shop!",
    "Miau! Eu também entendo de moda: tudo fica melhor com rosa e carinho!",
    "Boa ideia perguntar pra Stylist! Depois testa tudo na modelo pra eu ver!",
    "Conselho da Luna: escolha o look que te deixe mais feliz (e confortável pra me dar colo)!",
    "A Stylist escolheu bem, mas meu ronronar aprova ainda mais!",
    "Testa esse look na modelo agora, Mamãe! Quero dar minha nota!",
  ],
  closet: [
    "Eba, mais roupinhas! Só cuidado pra não deixar meu pelo branco nelas 🐾",
    "Olha esse closet crescendo! Tem espaço pra uma caminha rosa aí também?",
    "Usa o Remover fundo pra deixar tudo recortadinho que nem eu no sofá! ✨",
    "Miau! Tanta roupa linda que eu nem sei em qual caixa de papelão deitar primeiro!",
    "Closet digno de rainha! E da gatinha princesa dela também! 👑",
    "Já escaneou o look de hoje? Tô aqui esperando pra avaliar!",
    "Mamãe tá organizando tudo! Merece um descanso comigo no colo depois!",
  ],
};

export function pickRandomLunaPhrase(
  mood: LunaMood,
  excludePhrase?: string
): { phrase: string; photoIndex: number } {
  const pool = LUNA_PHRASES[mood];
  const candidates =
    pool.length > 1 && excludePhrase
      ? pool.filter((p) => p !== excludePhrase)
      : pool;
  const phrase = candidates[Math.floor(Math.random() * candidates.length)];
  const photoIndex = Math.floor(Math.random() * LUNA_PHOTOS.length);
  return { phrase, photoIndex };
}
