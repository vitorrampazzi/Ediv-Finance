export type HelpTopicId =
  "pesquisa" | "dividendos" | "conta" | "tecnico" | "sugestao";

export type HelpTopic = {
  id: HelpTopicId;
  title: string;
  description: string;
  suggestedSubject: string;
};

export const helpTopics: HelpTopic[] = [
  {
    id: "pesquisa",
    title: "Ranking e pesquisas",
    description: "Leia cenários, indicadores e teses das empresas.",
    suggestedSubject: "Dúvida sobre ranking e pesquisa de ações",
  },
  {
    id: "dividendos",
    title: "Aprender sobre dividendos",
    description: "Entenda os conceitos e acompanhe as aulas.",
    suggestedSubject: "Dúvida sobre dividendos e conteúdo educativo",
  },
  {
    id: "conta",
    title: "Conta e acesso",
    description: "Senha, confirmação de e-mail e seus dados.",
    suggestedSubject: "Ajuda com minha conta e acesso",
  },
  {
    id: "tecnico",
    title: "Algo não funcionou",
    description: "Conte o que aconteceu em uma página ou ferramenta.",
    suggestedSubject: "Problema técnico no site",
  },
  {
    id: "sugestao",
    title: "Ideias e sugestões",
    description: "Ajude a melhorar as pesquisas e a escola.",
    suggestedSubject: "Sugestão para a Escola do Dividendo",
  },
];

export type FaqCategoryId =
  "comecar" | "pesquisa" | "aulas" | "conta" | "atendimento";

export type FaqCategory = {
  id: FaqCategoryId;
  title: string;
  description: string;
  contactTopic: HelpTopicId;
};

export const faqCategories: FaqCategory[] = [
  {
    id: "comecar",
    title: "Primeiros passos",
    description: "O que é a Escola e o que a conta libera.",
    contactTopic: "pesquisa",
  },
  {
    id: "pesquisa",
    title: "Ranking e pesquisas",
    description: "Ordem, preço-teto, margem e cotação.",
    contactTopic: "pesquisa",
  },
  {
    id: "aulas",
    title: "Aulas e glossário",
    description: "Vídeos, exercícios, progresso e termos.",
    contactTopic: "dividendos",
  },
  {
    id: "conta",
    title: "Conta e segurança",
    description: "Cadastro, senha, e-mail e seus dados.",
    contactTopic: "conta",
  },
  {
    id: "atendimento",
    title: "Atendimento e problemas",
    description: "Atendimento, erros e sugestões.",
    contactTopic: "tecnico",
  },
];

// "todos": every visitor and member; "visitante": only without an account;
// "conta": only with a signed-in account.
export type SupportLink = {
  label: string;
  to: string;
  audience: "todos" | "visitante" | "conta";
};

export type SupportAnswer = {
  id: string;
  categoryId: FaqCategoryId;
  contactTopic?: HelpTopicId;
  question: string;
  paragraphs: string[];
  links: SupportLink[];
  keywords: string[];
};

export const supportKeywords: string[] = [
  "margem de segurança",
  "preço-teto",
  "cotação",
  "aulas",
  "vídeo",
  "senha",
  "e-mail",
  "excluir conta",
  "atendimento",
];

export const supportAnswers: SupportAnswer[] = [
  {
    id: "o-que-e",
    categoryId: "comecar",
    question: "O que é a Escola do Dividendo?",
    paragraphs: [
      "É uma plataforma de educação sobre ações e dividendos, apoiada nas pesquisas de um profissional de mercado. Aqui você estuda, consulta o ranking e lê a pesquisa de cada empresa.",
      "A Escola não executa ordens, não movimenta dinheiro e não faz recomendação individual de investimento. Para comprar ações, você usa a sua corretora.",
    ],
    links: [
      { label: "Conhecer a metodologia", to: "/metodologia", audience: "todos" },
    ],
    keywords: ["sobre", "plataforma", "corretora", "ordens"],
  },
  {
    id: "recomendacao",
    categoryId: "comecar",
    question: "A Escola diz quais ações eu devo comprar?",
    paragraphs: [
      "Não. O conteúdo é educativo e não é recomendação individual de investimento. O ranking e as pesquisas mostram a análise da equipe para você estudar e tirar as suas conclusões. A equipe também não indica compra ou venda nas conversas.",
      "Dividendos e resultados futuros não são garantidos. Empresas podem mudar a política de distribuição e passar por períodos ruins. Considere sempre os riscos e o preço pago.",
    ],
    links: [],
    keywords: ["recomendação", "comprar", "vender", "indicação", "garantia"],
  },
  {
    id: "sem-conta",
    categoryId: "comecar",
    question: "O que posso ver sem conta e o que a conta libera?",
    paragraphs: [
      "Sem conta, você vê a página inicial, o ranking resumido com as três empresas de maior margem de segurança e a página de cada uma delas, o glossário e um trecho da aula aberta.",
      "Com a conta, você acessa o ranking completo, a pesquisa de cada empresa com a cotação de mercado, todas as aulas com vídeo e exercício, o seu progresso e o atendimento com a equipe.",
    ],
    links: [
      { label: "Criar conta grátis", to: "/cadastro", audience: "visitante" },
    ],
    keywords: ["conta", "cadastro", "acesso", "liberar", "visitante", "grátis"],
  },
  {
    id: "ordem-ranking",
    categoryId: "pesquisa",
    question: "Como o ranking é ordenado?",
    paragraphs: [
      "Pela margem de segurança exibida, da maior para a menor. Empresas sem margem disponível ficam no fim da lista, e a posição mostrada é a dessa ordem.",
      "Como a margem acompanha a cotação de mercado, a ordem pode mudar ao longo do dia. No ranking completo, você também pode ordenar pelo nome da empresa.",
    ],
    links: [{ label: "Abrir o ranking", to: "/app/ranking", audience: "todos" }],
    keywords: ["ordem", "posição", "classificação", "ordenar"],
  },
  {
    id: "preco-teto",
    categoryId: "pesquisa",
    question: "O que é o preço-teto?",
    paragraphs: [
      "É o valor calculado na última análise publicada pela equipe para cada empresa. Ele não muda com a cotação do dia.",
      "O preço-teto só muda quando a equipe publica uma nova análise, em geral perto da divulgação dos resultados trimestrais. A aula sobre preço-teto mostra como o cálculo é feito.",
    ],
    links: [
      {
        label: "Entender preço-teto e margem",
        to: "/app/aprender#preco-teto",
        audience: "todos",
      },
    ],
    keywords: ["teto", "preço teto", "valor justo", "análise"],
  },
  {
    id: "margem",
    categoryId: "pesquisa",
    question: "Como a margem de segurança é calculada?",
    paragraphs: [
      "Margem de segurança = (preço-teto − cotação de mercado) ÷ preço-teto. O resultado aparece em porcentagem, com duas casas decimais.",
      "Quando a cotação passa do preço-teto, a margem fica negativa. Margem alta não é garantia de ganho: é uma referência para estudar a empresa junto com os riscos descritos na pesquisa.",
    ],
    links: [],
    keywords: ["margem", "segurança", "desconto", "cálculo", "negativa", "fórmula"],
  },
  {
    id: "margem-muda",
    categoryId: "pesquisa",
    question: "Por que a margem muda se o preço-teto continua igual?",
    paragraphs: [
      "Porque a margem compara o preço-teto, que fica fixo até a próxima análise, com a cotação de mercado, que varia durante o pregão. Se a ação cai, a margem sobe; se a ação sobe, a margem cai.",
      "A pesquisa é o centro da análise. A cotação serve só como referência de preço e não é previsão nem recomendação.",
    ],
    links: [],
    keywords: ["cotação", "preço", "variação", "mudou", "pregão", "bolsa"],
  },
  {
    id: "defasada",
    categoryId: "pesquisa",
    question: "O que quer dizer cotação \"defasada\" ou valor \"da pesquisa\"?",
    paragraphs: [
      "Quando não há uma cotação de mercado válida, o site mostra o último valor conhecido com a marca \"defasada\". Se não houver nenhum, mostra o preço e a margem da própria pesquisa, com a marca \"da pesquisa\".",
      "O site nunca mostra zero no lugar de um preço que não existe.",
    ],
    links: [],
    keywords: ["defasada", "da pesquisa", "sem cotação", "desatualizada"],
  },
  {
    id: "indicadores",
    categoryId: "pesquisa",
    question: "O dividend yield e o P/L mudam com a cotação?",
    paragraphs: [
      "Não. Dividend yield, P/L, dividendo projetado e os demais indicadores são os da pesquisa, na data em que ela foi feita. Só a margem de segurança acompanha a cotação de mercado.",
      "Um dividend yield alto não indica sozinho uma empresa melhor: um preço menor eleva o indicador sem que a empresa pague mais. Compare também lucro, geração de caixa, endividamento e a recorrência dos pagamentos.",
    ],
    links: [{ label: "Consultar o glossário", to: "/glossario", audience: "todos" }],
    keywords: ["dividend yield", "dy", "p/l", "indicadores", "dividendo projetado"],
  },
  {
    id: "nao-informado",
    categoryId: "pesquisa",
    question: "Por que um dado aparece como não informado ou indisponível?",
    paragraphs: [
      "Porque ele não faz parte da pesquisa ou não está disponível. Um campo vazio nunca quer dizer zero.",
      "Payout e lucro líquido anual, por exemplo, só aparecem quando a equipe inclui esses dados na pesquisa. Se suspeitar de um erro, quem tem conta pode avisar a equipe com o código da ação e a página.",
    ],
    links: [],
    keywords: ["sem dados", "vazio", "não informado", "indisponível", "payout", "lucro"],
  },
  {
    id: "proventos",
    categoryId: "pesquisa",
    question: "O que mostra o gráfico de proventos?",
    paragraphs: [
      "Os proventos por ano, separados por tipo: Dividendo, JCP e Outros (como rendimentos e restituição de capital). Pagamentos anunciados e ainda não feitos aparecem hachurados.",
      "Os valores são agrupados pela data de pagamento.",
    ],
    links: [],
    keywords: ["proventos", "jcp", "dividendos", "gráfico", "agendados"],
  },
  {
    id: "como-funcionam",
    categoryId: "aulas",
    question: "Como funcionam as aulas?",
    paragraphs: [
      "Cada aula tem um vídeo, um texto de apoio, os pontos principais e um exercício. As aulas seguem a ordem do curso, dos primeiros passos na bolsa até o preço-teto.",
      "Algumas falas dos vídeos citam aulas que ainda vão entrar no site.",
    ],
    links: [{ label: "Ir para as aulas", to: "/app/aprender", audience: "todos" }],
    keywords: ["aula", "curso", "vídeo", "exercício", "escola", "estudar"],
  },
  {
    id: "concluir-aula",
    categoryId: "aulas",
    question: "Como uma aula conta como concluída?",
    paragraphs: [
      "Quando você responde corretamente o exercício da aula. O tempo de vídeo assistido não conta.",
      "O progresso fica salvo na sua conta, e você retoma de onde parou em qualquer aparelho.",
    ],
    links: [],
    keywords: ["progresso", "concluída", "exercício", "resposta"],
  },
  {
    id: "aula-sem-conta",
    categoryId: "aulas",
    question: "Posso estudar sem criar conta?",
    paragraphs: [
      "Pode começar. A aula aberta, Ações: vantagens e riscos, mostra um trecho do conteúdo para quem não tem conta. Os vídeos, os exercícios e as outras aulas ficam disponíveis com a conta.",
      "O glossário é aberto a todos.",
    ],
    links: [
      { label: "Ver a aula aberta", to: "/app/aprender", audience: "todos" },
    ],
    keywords: ["sem conta", "grátis", "aula aberta", "visitante", "trecho"],
  },
  {
    id: "video-nao-abre",
    categoryId: "aulas",
    question: "O vídeo da aula não abre. O que faço?",
    paragraphs: [
      "Os vídeos aparecem para quem entrou na conta e carregam quando você clica no player. Confira se você está conectado e se o navegador ou alguma extensão não bloqueia vídeos incorporados.",
      "Se continuar, abra uma conversa com a equipe informando o título da aula, o navegador e o que aparece na tela.",
    ],
    links: [],
    keywords: ["vídeo", "player", "não abre", "não carrega", "youtube"],
  },
  {
    id: "glossario",
    categoryId: "aulas",
    question: "Onde encontro o significado de um termo?",
    paragraphs: [
      "No glossário, aberto a todos, com os termos usados no ranking e nas aulas explicados em linguagem simples.",
    ],
    links: [{ label: "Abrir o glossário", to: "/glossario", audience: "todos" }],
    keywords: ["glossário", "termo", "significado", "dicionário"],
  },
  {
    id: "criar-conta",
    categoryId: "conta",
    question: "Como crio minha conta?",
    paragraphs: [
      "Faça o cadastro com nome, e-mail e senha. Enviamos um link de confirmação para o seu e-mail, e a conta passa a funcionar depois que você clica nele.",
      "O link vale por 30 minutos. Se ele vencer, peça um novo link de confirmação.",
    ],
    links: [
      { label: "Criar conta grátis", to: "/cadastro", audience: "visitante" },
    ],
    keywords: ["cadastro", "criar conta", "registrar", "confirmar"],
  },
  {
    id: "email-nao-chegou",
    categoryId: "conta",
    question: "O e-mail de confirmação não chegou. O que faço?",
    paragraphs: [
      "Confira a caixa de spam, a de promoções e as outras pastas. Veja também se o endereço foi digitado corretamente.",
      "Depois, peça um novo link. Por segurança, nunca envie a sua senha nem o link de confirmação para ninguém, nem para a equipe.",
    ],
    links: [],
    keywords: ["não chegou", "spam", "confirmação", "reenviar", "link"],
  },
  {
    id: "esqueci-senha",
    categoryId: "conta",
    question: "Esqueci minha senha. Como recupero o acesso?",
    paragraphs: [
      "Use \"Esqueci minha senha\" na tela de entrada e informe o seu e-mail. Você recebe um link de uso único para criar uma nova senha.",
      "O link vale por 30 minutos.",
    ],
    links: [
      { label: "Recuperar acesso", to: "/recuperar-senha", audience: "todos" },
    ],
    keywords: ["senha", "esqueci", "recuperar", "acesso", "redefinir"],
  },
  {
    id: "alterar-email",
    categoryId: "conta",
    question: "Como altero o e-mail da minha conta?",
    paragraphs: [
      "Em Configurações, clique em \"Alterar e-mail\" e informe o novo endereço e a sua senha atual. Enviamos um link de confirmação para o novo e-mail.",
      "A troca só acontece quando você clica no link, que vale por 30 minutos. Até lá, o e-mail atual continua valendo para entrar, e ele também recebe um aviso sobre o pedido.",
    ],
    links: [{ label: "Abrir Configurações", to: "/app/config", audience: "todos" }],
    keywords: ["e-mail", "email", "trocar", "alterar", "mudar"],
  },
  {
    id: "trocar-senha",
    categoryId: "conta",
    question: "Como troco a senha ou saio de todos os aparelhos?",
    paragraphs: [
      "Em Configurações, na parte de segurança. A troca de senha pede a senha atual e encerra todas as sessões; depois, você entra de novo.",
      "Você também pode encerrar todas as sessões sem trocar a senha. Use uma senha só sua para a Escola do Dividendo e não a compartilhe em conversas.",
    ],
    links: [{ label: "Abrir Configurações", to: "/app/config", audience: "todos" }],
    keywords: ["senha", "sessões", "sair", "aparelhos", "segurança"],
  },
  {
    id: "dados-conta",
    categoryId: "conta",
    question: "Posso baixar meus dados ou excluir minha conta?",
    paragraphs: [
      "Sim. Em Configurações, você baixa os seus dados em um arquivo JSON e pode pedir a exclusão da conta, que exige a sua senha.",
      "A exclusão é permanente. Antes, baixe uma cópia do que quiser guardar e leia a política de privacidade.",
    ],
    links: [{ label: "Gerenciar meus dados", to: "/app/config", audience: "todos" }],
    keywords: ["excluir", "apagar", "dados", "lgpd", "privacidade", "baixar", "exportar"],
  },
  {
    id: "seguranca-conta",
    categoryId: "conta",
    question: "Como a Escola protege a minha conta?",
    paragraphs: [
      "A sua senha não fica guardada em texto: ela é protegida de um jeito que não permite lê-la de volta, nem pela equipe. As ações da conta são conferidas no servidor.",
      "A Escola do Dividendo nunca pede por e-mail a senha da corretora nem dados bancários.",
    ],
    links: [
      { label: "Política de privacidade", to: "/privacidade", audience: "todos" },
    ],
    keywords: ["segurança", "proteção", "golpe", "phishing", "senha"],
  },
  {
    id: "falar-equipe",
    categoryId: "atendimento",
    question: "Como falo com a equipe?",
    paragraphs: [
      "Pelas Conversas, dentro da sua conta. Cada assunto vira um atendimento privado, e as respostas ficam registradas para você consultar depois.",
      "O atendimento com a equipe é exclusivo para quem tem conta. Sem conta, você encontra aqui as respostas para as dúvidas mais comuns.",
    ],
    links: [
      { label: "Abrir minhas conversas", to: "/app/conversas", audience: "conta" },
      { label: "Criar conta grátis", to: "/cadastro", audience: "visitante" },
    ],
    keywords: ["contato", "falar", "equipe", "atendimento", "suporte", "conversa", "whatsapp", "telefone"],
  },
  {
    id: "prazo-resposta",
    categoryId: "atendimento",
    question: "Em quanto tempo a equipe responde?",
    paragraphs: [
      "Você pode enviar a sua pergunta a qualquer hora. As respostas seguem a disponibilidade da equipe e aparecem na mesma conversa.",
      "Para completar uma dúvida, responda na conversa já aberta em vez de abrir outra.",
    ],
    links: [],
    keywords: ["prazo", "tempo", "resposta", "demora", "horário"],
  },
  {
    id: "erro-pagina",
    categoryId: "atendimento",
    question: "Uma página deu erro. O que faço?",
    paragraphs: [
      "Atualize a página uma vez e confira a conexão. Se o erro continuar, anote o nome da página, o aparelho, o navegador, os passos até o erro e a mensagem que apareceu.",
      "Quem tem conta pode enviar esses detalhes à equipe pelas Conversas. Não envie senhas, links de confirmação, dados bancários ou dados da corretora.",
    ],
    links: [],
    keywords: ["erro", "bug", "não carregou", "travou", "problema"],
  },
  {
    id: "sugestao",
    categoryId: "atendimento",
    contactTopic: "sugestao",
    question: "Posso sugerir uma aula, uma empresa ou uma melhoria?",
    paragraphs: [
      "Pode, pelas Conversas. Diga o tema ou o código da empresa e o que você gostaria de entender; para melhorias, conte em qual página estava e o que dificultou.",
      "As sugestões ajudam a planejar o conteúdo, mas não garantem que a empresa ou a aula entre nas próximas publicações.",
    ],
    links: [],
    keywords: ["sugestão", "ideia", "sugerir", "empresa", "melhoria"],
  },
];

// The seven answers shown before "Ver todas", in this order.
export const principalAnswerIds: string[] = [
  "sem-conta",
  "ordem-ranking",
  "margem",
  "preco-teto",
  "como-funcionam",
  "esqueci-senha",
  "falar-equipe",
];

// Lowercase, without accents and without hyphens, on both sides of a search,
// so that "email" finds "e-mail" and "preco teto" finds "preço-teto".
export function normalizeHelpSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/-/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
}

// Each word of the query must appear in the question, the paragraphs, the
// search words or the category title. The search words are not shown.
export function searchSupportAnswers({
  query,
  categoryId = "",
}: {
  query: string;
  categoryId?: FaqCategoryId | "";
}): SupportAnswer[] {
  const terms = normalizeHelpSearch(query).split(/\s+/).filter(Boolean);
  return supportAnswers.filter((answer) => {
    if (categoryId && answer.categoryId !== categoryId) return false;
    const category = faqCategories.find((item) => item.id === answer.categoryId);
    const searchable = normalizeHelpSearch(
      [
        answer.question,
        ...answer.paragraphs,
        ...answer.keywords,
        category?.title || "",
      ].join(" "),
    );
    return terms.every((term) => searchable.includes(term));
  });
}

export function contactTopicFor(answer: SupportAnswer): HelpTopicId {
  if (answer.contactTopic) return answer.contactTopic;
  const category = faqCategories.find((item) => item.id === answer.categoryId);
  return category?.contactTopic || "pesquisa";
}
