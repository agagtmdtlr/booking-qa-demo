import { loadResults } from './data.ts';
import { mount } from './mount.tsx';
import { Slides } from './Slides.tsx';
import './slides.css';

mount(loadResults().then((results) => <Slides results={results} />));
