# Vá mã pixel-agents trước khi build. Thiếu đoạn cần thay thì dừng, không build nhầm.
import pathlib, shutil, sys

src = pathlib.Path(sys.argv[1]) / 'webview-ui/src'
here = pathlib.Path(__file__).parent
shutil.copy(here / 'finsight.ts', src / 'finsight.ts')
shutil.copy(here / 'transport.ts', src / 'transport/index.ts')

app = src / 'App.tsx'
code = app.read_text()
start = code.index('  // Browser runtime (dev or static dist): dispatch mock messages')
end = code.index('  const editor = useEditorActions(', start)
code = code[:start] + '  useEffect(() => {\n    void mountFinsight(getOfficeState);\n  }, []);\n\n' + code[end:]
code = code.replace("import { isBrowserRuntime,", "import { mountFinsight } from './finsight.js';\nimport { isBrowserRuntime,", 1)
assert 'mountFinsight }' in code
app.write_text(code)

main = src / 'main.tsx'
code = main.read_text()
start = code.index('  // browserMock is for Vite dev mode only')
end = code.index('  createRoot(', start)
code = code[:start] + code[end:]
code = code.replace("import { isBrowserRuntime } from './runtime';\n", '')
main.write_text(code)
