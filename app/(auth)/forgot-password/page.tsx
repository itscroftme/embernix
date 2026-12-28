import {AuthForm} from '@/components/auth-form';
import {authPageProps} from '@/lib/auth-page';
export const metadata={title:'Forgot password?'};
export default async function Page({searchParams}:{searchParams:Promise<{next?:string;email?:string;error?:string;reset?:string}>}){
 const props=await authPageProps('forgot-password',await searchParams);
 return <AuthForm mode="forgot-password" title="Forgot password?" {...props}/>;
}
