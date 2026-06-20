import { redirect } from 'next/navigation';

export default function ConfigIndex() {
  redirect('/config/general');
}