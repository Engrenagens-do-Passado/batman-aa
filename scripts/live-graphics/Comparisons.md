# Comparações no menu gráfico do Arkham Asylum

A variante de teste usa o controlador GFx do HelenHook. Ao mudar de linha, o controlador oculta o painel anterior e mostra apenas o painel da nova opção. A linha Apply Changes não tem painel. A navegação não chama o worker de aplicação. O painel é estático e mostra duas alternativas identificadas. OFF continua em cima e ON embaixo, mesmo se o valor selecionado mudar.

## Carregamento dinâmico e integridade da instalação

A instalação da Steam é somente uma fonte de leitura. Não colocar DLLs, scripts, pacotes, cache ou configurações na instalação, nem substituir arquivos temporariamente para depois restaurá-los. Manter o launcher e os componentes do HelenHook no ambiente de teste separado. A execução normal pela Steam deve continuar independente desse ambiente.

O pacote combinado declara o menu e as legendas como arquivos virtuais em modo `delta-on-read`. O HelenHook valida a identidade da base e fornece os dados modificados ao processo durante a leitura. Se o jogo solicitar mapeamento de arquivo, a versão reconstruída pode ficar no cache privado do HelenHook. O mapa completo gerado na montagem serve para validar o delta e deve permanecer fora da instalação. A rota de opções gráficas redireciona leituras e gravações para dados da sessão.

Para verificar uma nova montagem, conferir os manifestos ativos, comparar os hashes dos arquivos do jogo com os originais e verificar se a instalação contém arquivos extras do mod. Conferir também os destinos reais de links e a independência dos arquivos graváveis. Uma comparação de hashes após encerrar o processo, sozinha, não detecta uma alteração temporária.

## Evidência da versão Steam GOTY 1.0

O teste de 23 de dezembro de 2026 usou Proton Experimental, uma cópia isolada com seu próprio prefixo, a interface em inglês e o mapa FE_Benchmark. A resolução registrada foi 1280 × 707 em uma tela virtual 1280 × 720. O benchmark foi executado uma vez como referência e novamente com uma única chave alterada por sessão. O relógio da captura foi independente do jogo. As posições foram alinhadas pela imagem e revisadas visualmente. Não há garantia de que os instantes sejam idênticos. O mesmo retângulo foi usado nos dois quadros de cada comparação, sem simular o efeito ou ajustar a luminosidade.

| Linha GFx | Opção | OFF | ON | Região observada |
|---|---|---|---|---|
| 6 | Bloom | Bloom 475 | Referência 476 | Brilho ao redor das lâmpadas |
| 7 | Dynamic Shadows | DynamicShadows 502 | Referência 518 | Sombra abaixo dos pés do guarda |
| 12 | Ambient Occlusion | Referência 522 | AmbientOcclusion 530 | Junção dos painéis da parede |

As demais onze linhas têm explicações. VSync, em particular, precisa de movimento para demonstrar tearing. As outras execuções não forneceram evidência visual suficientemente clara para publicar novos pares nesta revisão. O teste percorreu as 14 linhas e confirmou que a última ação retira o painel. A apresentação foi verificada no menu em inglês. Não há medição de custo por quadro ou cobertura de todas as telas e idiomas.

O teste desligou as sombras, aplicou, fechou o menu e voltou à opção. A leitura do arquivo redirecionado confirmou DynamicShadows=False. O mesmo processo 2782509 restaurou DynamicShadows=True. Cada pedido recebeu Helen_GraphicsStatus 2. O arquivo original da sessão manteve o SHA-256 3916852f0aa2a947f1255edfc919f1c6d0cd77d8ed6e83e9196682edb3d7e039. O benchmark comparativo foi feito em processos distintos. Esta releitura não prova que os pixels da campanha mudem sem recarregar o mapa.

O catálogo 0.4.0 separa graphics.in_game_menu, graphics.apply_without_restart e graphics.screenshot_comparison. A última capacidade exige no contexto tanto o pacote batman-aa-live-graphics como o marcador de variante batman-aa-graphics-comparisons. O marcador é metadado do launcher, não o ID de um pacote extra a instalar. A cobertura é parcial.

## Reproduzir e estender

O pacote padrão sem o parâmetro ComparisonSet não inclui imagens. Para criar outro, preparar dois JPEGs locais originais de 1280 × 720 do mesmo trecho do benchmark para cada efeito. Manter o ângulo da câmera e todas as outras opções. Anotar a região em pixels, com largura par e altura igual à metade da largura. Conferir a polaridade do arquivo INI, especialmente DisableSphericalHarmonicLights. O gerador rejeita valores divergentes, nomes com caminhos, hashes incorretos, quadros idênticos, recortes inválidos e linhas duplicadas. A análise causal e a equivalência de câmera exigem revisão humana.

O manifesto da execução encontra-se em `C:\dev\helenhook\output\aa-quality-v2\screenshots\set-2.json`. Cada item de comparisons possui setting, hint, crop (x, y, width), off e on. Cada estado contém file, value, sha256 e, para rastreamento, frame. Um exemplo para novos conjuntos é o [manifesto usado no teste](comparison-set.example.json). Guardar os JPEGs privados na mesma pasta do manifesto. A legenda curta do painel deve caber em uma linha.

```powershell
Set-Location C:\dev\helenhook
$g = 'C:\dev\helenhook\games\HelenBatmanAA\scripts\live-graphics'
$root = 'C:\dev\helenhook\output\aa-quality-v2'
& "$g\Test-ControllerRoundTrip.ps1" -Screen -Subtitles -OutputRoot "$root\fresh-gfx"
node "$g\Test-Comparisons.js" "$root\fresh-gfx\decompiled\scripts\DefineSprite_600_ScreenOptionsGraphics\frame_1\DoAction.as"
& "$g\Stage-GraphicsPackage.ps1" -GfxRoot "$root\fresh-gfx" -Subtitles -ComparisonSet "$root\screenshots\set-2.json" -OutputRoot "$root\fresh-package"
```

Para validar o gerador após a montagem, passar uma pasta temporária alocada pelo Sweet Storage em `$scratch`. O último argumento é opcional e permite comparar com um filme já testado no jogo.

```powershell
node "$g\Test-ComparisonBuilder.js" "$root\fresh-gfx\Controller.gfx" "$root\screenshots\set-2.json" $scratch "$root\pack-2\MainV2-comparisons.gfx"
```

O teste rejeita nove conjuntos inválidos e compara os comandos GFx e os pixels das fotos em duas gerações. A suavização das letras pelo Windows variou entre sessões. Por isso, o teste entre gerações exclui o texto e as etiquetas sobrepostas. A reextração de cada pacote continua exigindo igualdade byte a byte com o respectivo filme. A galeria local está em `C:\dev\helenhook\output\asylum-graficos.html`.

Usar destinos novos a cada execução. A montagem completa também aceita ComparisonSet no script `C:\dev\helenhook\games\HelenBatmanAA\scripts\Stage-CombinedLivePack.ps1`. São necessários os pré-requisitos do construtor GFx existente e o SDK .NET 8 com Windows Desktop. O construtor codifica os painéis em imagens sem perdas no filme local. A etapa de empacotamento reextrai o filme e verifica a reconstrução do delta. Manter os arquivos do jogo e as capturas dentro do ambiente autorizado.
