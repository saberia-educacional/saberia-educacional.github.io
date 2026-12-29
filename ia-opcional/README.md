# SABERIA — IA generativa opcional (V8)

A síntese local do módulo funciona sem esta função. Este diretório contém
somente o código-fonte opcional de um endpoint HTTPS Firebase Cloud Functions.
Não copie o diretório para a publicação estática do GitHub Pages.

## Ativação opcional, em ambiente autorizado

1. Use uma cópia local desta pasta, no projeto Firebase SABERIA `saberia-e225b`.
   Confirme versão atual da Firebase CLI, ambiente Node 22, faturamento e
   disponibilidade do serviço. Configure custos, quotas e autorização
   institucional antes de fazer implantação. Não use chaves de outro projeto.
2. Instale as dependências (`npm install`) e autentique o Firebase CLI. Incorpore
   esta função ao projeto Functions existente; se já houver `firebase.json`,
   preserve os demais codebases. O `firebase.json` incluído é apenas um exemplo
   para uma implantação separada neste diretório.
3. Defina os parâmetros `CONSELHO_AI_PROVIDER` (`gemini` ou `openai`),
   `CONSELHO_AI_MODEL` (identificador de um modelo suportado pela conta),
   `CONSELHO_FRONTEND_ORIGIN` (origem exata do GitHub Pages, HTTPS, sem caminho).
   O CLI pode solicitá-los durante deploy. Não coloque segredo em `.env` pública.
4. Configure o segredo `CONSELHO_AI_KEY` com `firebase functions:secrets:set
   CONSELHO_AI_KEY --project saberia-e225b` e forneça a credencial via CLI.
5. Se usar o `firebase.json` incluído, implante somente esse codebase com
   `firebase deploy --only functions:conselho-ai --project saberia-e225b`.
   Se integrar a um ambiente existente, ajuste o comando à sua configuração,
   sem substituir nem excluir funções de outros módulos.
6. No ambiente de IA do Conselho, informe o endpoint HTTPS fornecido para
   `conselhoAI` do mesmo projeto (por padrão us-central1). Teste com uma
   instituição de teste e uma conta autorizada. Não use dados pessoais reais.

A função verifica o ID token do Firebase, o vínculo institucional e a
permissão no conselho, limita a 20 requisições por usuário/dia e aceita somente
indicadores agregados estruturados (não aceita textos de alunos ou notas
individuais). Os registros de limite são geridos apenas pelo serviço Admin;
nenhuma permissão adicional de leitura/gravação do cliente é necessária.
A consulta ao provedor pode gerar custos. O backend não foi implantado nem
foram feitos testes reais com credenciais ou modelos externos. A síntese
local é a alternativa sem API. Respostas generativas exigem revisão humana.

## Professor Digital (V1)
O mesmo codebase inclui o endpoint adicional professorAI, usando a mesma
origem, configuração de modelo e segredo, mas com autenticação e limite de
20 solicitações por usuário/dia próprios. Para ativá-lo, publique o codebase
com ambos os exports (preserve funções já instaladas) e informe ao ambiente
Professor Digital a URL HTTPS do endpoint professorAI no mesmo projeto.
Não é necessário implantar se a síntese local for suficiente.
O formulário transmite somente tema geral, componente, nível, objetivo e
duração informados voluntariamente; NÃO preencha nomes, notas, laudos ou
outros dados pessoais. O endpoint não consulta registros de estudantes. O
serviço externo pode gerar custo; exija autorização institucional e revisão
humana. Nenhum endpoint foi implantado ou testado com credenciais reais.
