# PFS · Abordagem dos Perfis (PWA), versão 2.4

Site em HTML, CSS e JavaScript puro. Os dados ficam só no navegador do aparelho (localStorage).

## Como testar no computador
1. Se você já usou uma versão anterior, abra-a e baixe um backup na aba Dados.
2. Descompacte esta pasta e dê dois cliques em `index.html`.
3. Se seus perfis não aparecerem sozinhos, carregue o backup na aba Dados. Os da versão 1 entram em uma visualização chamada "Meus perfis".

Abrindo assim, o modo offline e o botão "Instalar" não funcionam: eles precisam do site publicado em HTTPS.

## Organização dos arquivos
- `index.html`: estrutura de todas as telas e janelas.
- `css/style.css`: visual. Cores e esquemas no topo, ajustes de celular no final.
- `js/config.js`: preferências deste aparelho (modo, esquema de cores, ordem e exibição das listas).
- `js/util.js`: funções usadas por todas as telas (datas, avisos, janelas, avatar).
- `js/perfis.js`: regras do PFS (níveis, média dos subperfis, situação em relação ao ideal).
- `js/storage.js`: salvar, carregar, backup e conversão dos dados de versões anteriores.
- `js/estado.js`: os dados abertos no momento.
- `js/tela-visualizacoes.js`, `tela-perfis.js`, `tela-grafico.js`, `tela-eventos.js`, `tela-tags.js`, `tela-historico.js`, `tela-config.js`: uma tela cada.
- `js/grafico-linhas.js`: desenho dos gráficos mensal e anual.
- `js/sincronizar.js`: troca de dados entre dois aparelhos por QR Code.
- `js/bibliotecas/`: código de terceiros usado na sincronização (licenças em `LICENCAS.txt`).
- `js/app.js`: navegação, backup e instalação.
- `sw.js`: guarda os arquivos para uso offline. Ao alterar qualquer arquivo, aumente `VERSAO`. O número mostrado em Sobre é o `VERSAO_SITE`, em `js/app.js`, junto com os links do GitHub (`LINKS`).

## Visualização Geral
- Existe sempre e mostra todos os perfis. Um perfil pode ser só da Geral ou de uma visualização (e aí aparece nas duas).
- Um registro feito na Geral é salvo em cada visualização, e os registros de cada visualização aparecem na Geral.

## Sincronização por QR Code
- Os dois aparelhos trocam os dados direto, com criptografia. O servidor público do PeerJS apresenta um ao outro e pode repassar os dados, mas não consegue lê-los.
- De cada item fica a mudança mais recente, inclusive exclusões.
- Se o endereço do site mudar, atualize `SITE` no começo de `js/sincronizar.js`.

## Como as médias são feitas
- Cada registro entra na semana do mês em que termina: dias 1–7, 8–14, 15–21, 22–28 ou 29 até o fim.
- Dois registros na mesma semana viram uma média. O valor do mês é a média das suas semanas.
- Só o registro mais novo muda o nível atual dos perfis.
