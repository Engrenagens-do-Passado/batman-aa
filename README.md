# Batman Arkham Asylum GOTY · Acessibilidade

Mod experimental para PC. Use a sua cópia do jogo e mantenha bancos de legendas, texturas, capturas, pacotes e binários fora do Git. Os testes de campanha foram feitos no Linux com Proton. A cobertura é parcial.

## Preparação

Este projeto ocupa `games/HelenBatmanAA` no HelenHook. Para obter os projetos nas versões compatíveis, clone o HelenHook com `git clone --recurse-submodules`. Em um clone existente, use `git submodule update --init --recursive`. O alvo Win32 depende dos adaptadores de Asylum, City e Origins. Knight usa um auxiliar x64 e Direct3D 11.

Gere os bancos localmente com o importador C# em `tools/HelenCaptions` do HelenHook. Os caminhos dos exemplos são ilustrativos. Execute os comandos a partir da raiz do HelenHook e use uma pasta isolada para os testes. Não copie arquivos para a pasta da Steam.

## Asylum · legendas e opções gráficas

O painel de legendas foi exercitado em inglês no Proton, incluindo a escolta inicial e um anúncio durante combate. A tela de opções gráficas tem suporte experimental a comparações feitas com capturas locais. Os perfis de gráficos e legendas usam processos isolados.

## Entradas locais

Use a edição Steam GOTY em inglês, o leitor Unreal3 do projeto demake-harness, .NET 10 para o atlas, .NET 8 para o construtor GFx, Node, FFDec, MSVC e a compilação do worker do HelenHook. Defina DemakeHarnessRoot como a pasta que contém src/Unreal3. Gere o banco pelo importador Asylum do HelenCaptions. Os arquivos de trabalho de FFDec e os pacotes de varejo precisam ser preparados localmente antes da montagem. Consulte os scripts de preparação, de verificação do frontend e de geração dos pacotes em scripts. Nunca use a instalação como destino.

No prompt x64 de desenvolvimento do Visual Studio, compile o wrapper usando os fontes e a licença de miniLZO incluídos. Execute a partir da raiz do HelenHook.

~~~powershell
Push-Location games/HelenBatmanAA/builder/tools/NativeSubtitleExePatcher/MiniLzoDll
cl /nologo /O2 /LD minilzo_wrapper.c minilzo-2.10/minilzo.c /link /OUT:MiniLzoDll.dll
Pop-Location
$env:HELEN_ASYLUM_STARTUP = 'D:\steam\steamapps\common\Batman Arkham Asylum GOTY\BmGame\CookedPC\Startup_INT.upk'
~~~

O gerador valida o pacote e a página MediumFont_PageA. A cada montagem, decodifica DXT5 e amplia 4× com interpolação bilinear determinística. O resultado em BGRA8 tem hash fixo. Essa nova textura ainda precisa de validação visual no jogo.

## Montagem local

Com os pacotes originais, os recursos GFx extraídos e o worker configurado, escolha um diretório de saída novo.

~~~powershell
& games/HelenBatmanAA/scripts/Stage-CombinedLivePack.ps1 -OutputRoot "$PWD/output/asylum-new" -WorkerBuildRoot "$PWD/output/worker/build"
~~~

A montagem gera os deltas, a textura e os perfis. O comando não instala o mod. Compile as DLLs do HelenHook habilitando HelenLiveScripts e HelenStartupScripts. Os testes de cobertura de falas podem rodar sem o jogo.

~~~powershell
python -B games/HelenBatmanAA/scripts/live-subtitles/test_speech_coverage.py
~~~
