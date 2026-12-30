import { CodePage } from './CodePage.tsx';
import { loadCode, loadResults } from './data.ts';
import { mount } from './mount.tsx';
import './code.css';

mount(Promise.all([loadResults(), loadCode()]).then(([results, code]) => <CodePage results={results} code={code} />));
