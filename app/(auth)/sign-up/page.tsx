import {AuthForm} from '@/components/auth-form';
import {authPageProps} from '@/lib/auth-page';
export const metadata={title:'Create account'};
export default async function Page({searchParams}:{searchParams:Promise<{next?:string;email?:string;error?:string;reset?:string}>}){
 const props=await authPageProps('sign-up',await searchParams);
 return <AuthForm mode="sign-up" title="Create account" {...props}/>;
}
