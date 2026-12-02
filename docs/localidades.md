# Localidades de vagas

Consumidores: `workspace-form` no modo `job` (criar/editar) e filtros de `vagas`.
Cadastro, perfil e editor de perfil não contêm país/estado/cidade. Outros modos
do workspace não foram migrados. Rotas de vaga nova/edição já existiam.

## Fonte, licença e cobertura

Dados: [GeoNames](https://www.geonames.org/), disponibilizados sob
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
O [README oficial](https://download.geonames.org/export/dump/readme.txt)
confirma licença e ausência de garantia de precisão, atualidade ou completude.
Não é ODbL. Atribuição também aparece no formulário.

Entradas oficiais fornecidas por Hermes, release Last-Modified 18/11/2026:
`countryInfo.txt`, `admin1CodesASCII.txt`, `cities500.zip` e
`geonames-readme.txt`, em
`.hermes-local/visual-final-20261117/international-localities`.
SHA-256:

| Arquivo | SHA-256 |
| --- | --- |
| cities500.zip | 682a5f7e48463d64663755b3a4e17219dc4f27cea35d4b88c194d73a9bf453d1 |
| countryInfo.txt | 79f8f59ea01cbb40438bf1856dd6c2ff201f03f8fc72d0530b2646aaf603ef04 |
| admin1CodesASCII.txt | 2e4867f5397acb056ea26377601b57af37cb4c81399770225018e9e439e91ad3 |
| geonames-readme.txt | b1957379b6c1242c700c98ac9a8aa0a09f56c3c0a50ee72175527005f48ef2c5 |

`cities500` cobre população >500 **ou** sedes administrativas até PPLA4.
O README estima ~185 mil; este arquivo contém 237.315 registros aceitos,
zero descartados e 231.105 nomes distintos por país/região.
252 entradas de países/territórios, 3.865 regiões; 246 entradas têm cidades.
Não inferir cobertura integral nem equivalência político-administrativa.

Transformações: apenas códigos de referência e nomes, UTF-8 NFC, remoção de
espaços externos, rejeição de controles/formatação, limite de 100 unidades UTF-16,
deduplicação de nomes dentro da mesma região e ordenação determinística.
Usa-se a coluna `name`, não `asciiname`: acentos são mantidos.
A fonte pode usar exônimos (por exemplo Lisbon); não contém traduções completas
nem garante o nome preferido local. É sempre possível digitar Lisboa ou qualquer
nome local. Brasil é o rótulo do país BR; estados/municípios BR continuam no IBGE.
Códigos sem correspondência administrativa ficam no grupo interno `_`;
isso não vira um estado fictício obrigatório. Lugares homônimos na mesma região
são uma única sugestão, sem coordenadas ou falsa precisão.

4.184 JSON de dados, 3.198.474 bytes (manifesto separado); índice de países
8.558 bytes; maior arquivo 55.806 bytes; 74 regiões têm lista vazia explícita.
Os assets são copiados pelo build e consultados sob a mesma origem, por país
e região. Não há import de JSON no JavaScript inicial, chave, serviço pago,
nova dependência npm ou download de allCountries.

## Contrato e preservação

`LocalidadesService` é compartilhado pelo formulário e pelos filtros.
Digitação é explícita em cada campo e permanece disponível em falhas de rede.
Estado é opcional. Somente alteração do pai pelo usuário limpa dependentes;
carga, retry e releitura não substituem nomes salvos. Inscrições canceladas
invalidam respostas antigas e liberam loading. Região manual não recebe
sugestões atribuídas a outra região.

`VagasService` usa GET /vagas, GET /vagas/{id}, POST /vagas e PUT /vagas/{id},
com o interceptor existente de sessão/CSRF. Job não tem sucesso localStorage.
A lista relê ao entrar e os filtros derivam das vagas reais, incluindo nomes
manuais/legados. POST/PUT confirmam sucesso somente depois da resposta.
Erro de transporte mantém o rascunho; uma resposta perdida não permite afirmar
que o servidor não gravou (não há idempotência de criação neste escopo mínimo).

Backend reutiliza Vaga/VagaRepository; DTO não aceita autoria como dado confiável.
Sessão válida e CSRF continuam obrigatórios para escrita. Mentora/admin criam
e editam apenas sua autoria (papel + ID); estudantes somente leem.
Legados sem autoria ficam legíveis, não editáveis, sem atribuição automática.
País/cidade obrigatórios, estado opcional; 100 caracteres e rejeição de Cc/Cf.
Nomes manuais/Unicode não são comparados com catálogo. Colunas de localidade
existentes não mudam; duas colunas nullable de autoria são aditivas.
Não há candidatura, exclusão ou API de outros domínios nova.

## Manutenção

Atualização deliberada, sugerida trimestralmente: obter novamente só os três
arquivos oficiais e README; conferir licença/data/hashes; gerar para diretório
novo vazio; revisar manifestos, diferenças, cobertura, tamanhos e nomes focais.
Não apagar valores persistidos ou converter nomes antigos ao atualizar a base.

A partir da raiz do workspace:

```sh
rtk proxy python3 hipatec-app/scripts/generate-localities.py CAMINHO_DOS_EXTRATOS DIRETORIO_NOVO_VAZIO
rtk proxy python3 hipatec-app/scripts/test_localities.py
```

Após revisão, substituir exclusivamente os assets de localidade pelo diretório
novo (evita chunks obsoletos), atualizar os hashes/documentação e as expectativas
de cobertura do teste. Publicar os assets junto do frontend; a atualização não
requer regravar vagas. Não executar migração automaticamente pelo gerador.
