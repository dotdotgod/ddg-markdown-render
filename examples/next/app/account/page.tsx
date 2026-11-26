import { headers } from 'next/headers';
import { authorizeExample } from '../../lib/auth';
import { loadAccount } from '../../lib/content';

export default async function Account() {
  const access = authorizeExample(await headers());
  if (access instanceof Response) throw new Error('Host policy denied access');
  const data = loadAccount(access.user);
  return <><h1>{data.title}</h1><p>{data.message}</p></>;
}
