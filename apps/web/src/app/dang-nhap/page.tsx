import {LoginPage} from './screen';
import { requestLanguage } from '@/lib/server/language';
import { pageText } from '@/lib/page-text';

export async function generateMetadata() {
  return pageText('/dang-nhap', await requestLanguage());
}
export default function Page(){return <LoginPage/>;}
