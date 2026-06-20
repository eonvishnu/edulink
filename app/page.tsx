import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export default async function Home() {
  const cookieStore = await cookies();
  const session = cookieStore.get('__session');

  if (session) {
    redirect('/dashboard');
  } else {
    redirect('/login');
  }
}