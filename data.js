// Matérias típicas de edital de Polícia Militar e cronograma semanal predefinido.
const SUBJECTS = [
  {id:'port', nome:'Língua Portuguesa', ico:'Pt', topics:['Interpretação e compreensão de textos','Tipologia e gêneros textuais','Ortografia e acentuação gráfica','Classes de palavras','Sintaxe da oração e do período','Concordância verbal e nominal','Regência verbal e nominal e crase','Pontuação','Colocação pronominal','Semântica e figuras de linguagem','Reescrita de frases e redação oficial']},
  {id:'dconst', nome:'Direito Constitucional', ico:'§', topics:['Princípios fundamentais','Direitos e garantias fundamentais (art. 5º)','Remédios constitucionais','Direitos sociais, nacionalidade e direitos políticos','Organização do Estado','Poderes Executivo, Legislativo e Judiciário','Segurança pública (art. 144)','Defesa do Estado e das instituições democráticas','Administração Pública (art. 37)']},
  {id:'rl', nome:'Raciocínio Lógico e Matemática', ico:'∴', topics:['Proposições e conectivos lógicos','Tabela-verdade e equivalências','Negação de proposições','Argumentação e silogismos','Diagramas lógicos','Verdades e mentiras / lógica de argumentação','Análise combinatória','Probabilidade','Sequências e padrões']},
  {id:'dpen', nome:'Direito Penal', ico:'⚖', topics:['Princípios do Direito Penal','Aplicação da lei penal','Teoria do crime: fato típico','Ilicitude e excludentes','Culpabilidade','Concurso de crimes e tentativa','Crimes contra a pessoa','Crimes contra o patrimônio','Crimes contra a Administração Pública','Penas e extinção da punibilidade']},
  {id:'dpp', nome:'Direito Processual Penal', ico:'⚖', topics:['Inquérito policial','Ação penal','Prisão em flagrante','Prisão preventiva, temporária e liberdade provisória','Provas','Competência','Nulidades','Medidas cautelares','Juizados Especiais Criminais (Lei 9.099)']},
  {id:'dh', nome:'Direitos Humanos', ico:'DH', topics:['Teoria geral e gerações de direitos','Declaração Universal dos Direitos Humanos','Convenção Americana (Pacto de San José)','Sistemas ONU e OEA','Uso da força e armas de fogo pelos agentes de segurança','Lei de Tortura (9.455/97)','Lei de Abuso de Autoridade (13.869/19)']},
  {id:'dpm', nome:'Direito Penal Militar', ico:'⚔', topics:['Crime militar (art. 9º do CPM)','Aplicação da lei penal militar','Crimes contra o serviço e o dever militar','Deserção, insubordinação e abandono de posto','Penas e medidas de segurança no CPM','Concurso de crimes e extinção da punibilidade']},
  {id:'dpmp', nome:'Direito Processual Penal Militar', ico:'⚔', topics:['Inquérito policial militar','Ação penal militar','Prisão em flagrante e menagem','Processo de deserção','Justiça Militar: competência e organização']},
  {id:'cgia', nome:'Criminologia', ico:'Cr', topics:['Conceito, objeto e métodos da Criminologia','Escolas Clássica e Positivista','Escola de Chicago e Teoria da Anomia','Teoria do Labelling Approach','Teoria Crítica e Teoria das Janelas Quebradas','Vitimologia','Prevenção do Crime: primária, secundária e terciária','Policiamento comunitário e prevenção delitiva']},
  {id:'dadm', nome:'Direito Administrativo', ico:'Ad', topics:['Princípios da Administração Pública','Poderes administrativos','Atos administrativos','Agentes públicos','Responsabilidade civil do Estado','Improbidade administrativa','Organização administrativa','Controle da Administração']},
  {id:'leg', nome:'Legislação PMDF', ico:'★', topics:['Hierarquia e disciplina militar','Estatuto dos Militares Estaduais','Regulamento disciplinar: transgressões e sanções','Ética e deontologia policial militar','Organização básica da Polícia Militar']},
  {id:'crim', nome:'Legislação Penal Especial', ico:'Lp', topics:['Lei de Drogas (11.343/06)','Estatuto do Desarmamento (10.826/03)','Lei Maria da Penha (11.340/06)','ECA: atos infracionais e medidas','Crimes hediondos (8.072/90)','Organizações criminosas (12.850/13)']},
  {id:'info', nome:'Informática', ico:'</>', topics:['Windows e organização de arquivos','Excel / Calc','Word / Writer','Internet, navegadores e buscas','E-mail e comunicação','Segurança da informação e malwares','Redes de computadores','Computação em nuvem']},
  {id:'mat', nome:'Matemática', ico:'∑', topics:['Porcentagem','Razão e proporção','Regra de três','Juros simples e compostos','Equações e sistemas','Geometria plana','Média, mediana e moda','Conjuntos']},
  {id:'atual', nome:'Atualidades e Conhecimentos Gerais', ico:'🌎', topics:['Segurança pública no Brasil','Atualidades políticas e sociais','Geografia e história do estado','Meio ambiente e sustentabilidade','Tecnologia e sociedade']}
];

const BANCAS = [
  {id:'CEBRASPE', ce:true, desc:'Antiga CESPE. Itens para julgar Certo ou Errado, textos longos, literalidade da lei e jurisprudência. Um item errado anula um certo.',
   style:'itens de julgamento Certo/Errado, assertivas longas, palavras absolutas (sempre, nunca, somente) como armadilha, cobrança de literalidade da lei e de jurisprudência do STF e do STJ'},
  {id:'FGV', desc:'Múltipla escolha (A a E), enunciados longos, casos hipotéticos e interdisciplinaridade.',
   style:'múltipla escolha com cinco alternativas, enunciados longos com situação hipotética, interpretação e interdisciplinaridade, alternativas bem elaboradas'},
  {id:'VUNESP', desc:'Múltipla escolha, questões diretas e objetivas, muito apegadas ao texto da lei.',
   style:'múltipla escolha com cinco alternativas, questões diretas e objetivas, forte apego à letra da lei e a conceitos clássicos'},
  {id:'IBFC', desc:'Múltipla escolha objetiva, cobrança literal e conceitual.',
   style:'múltipla escolha com cinco alternativas, cobrança literal e conceitual, enunciados curtos'},
  {id:'CEOSP', desc:'Múltipla escolha objetiva no padrão de concursos de segurança pública.',
   style:'múltipla escolha com cinco alternativas, objetiva, padrão de concursos de segurança pública'},
  {id:'AOCP', desc:'Múltipla escolha, equilíbrio entre letra da lei e aplicação prática.',
   style:'múltipla escolha com cinco alternativas, equilíbrio entre texto legal e aplicação prática'}
];

const UFS = ['AC','AL','AM','AP','BA','CE','DF','ES','GO','MA','MG','MS','MT','PA','PB','PE','PI','PR','RJ','RN','RO','RR','RS','SC','SE','SP','TO'];
const LEVELS = ['Iniciante','Intermediário','Avançado'];

// Cronograma predefinido (0 = domingo)
const WEEK = [
  {d:'Domingo', b:['mat','atual'], rev:'Revisão geral da semana + refazer questões erradas'},
  {d:'Segunda', b:['port','dconst'], rev:'Revisão dos erros do dia'},
  {d:'Terça', b:['rl','dpen'], rev:'Revisão dos erros do dia'},
  {d:'Quarta', b:['dpp','dh'], rev:'Revisão dos erros do dia'},
  {d:'Quinta', b:['dpm','dpmp'], rev:'Revisão dos erros do dia'},
  {d:'Sexta', b:['dadm','leg'], rev:'Revisão dos erros do dia'},
  {d:'Sábado', b:['crim','info'], rev:'Revisão dos erros do dia'}
];
const HORAS = ['08:00 – 10:00','10:30 – 12:30'];
