import { loadHome } from '../lib/content';

export default function Home() {
  const data = loadHome();
  return <><h1>{data.title}</h1><p>{data.description}</p></>;
}
