import { App } from './App.tsx';
import { loadResults } from './data.ts';
import { mount } from './mount.tsx';

mount(loadResults().then((results) => <App results={results} />));
