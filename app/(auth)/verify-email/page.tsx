import {AuthForm} from '@/components/auth-form';
import {authPageProps} from '@/lib/auth-page';
export const metadata={title:'Verify your email'};
export default async function Page({searchParams}:{searchParams:Promise<{next?:string;email?:string;error?:string;reset?:string}>}){
 const props=await authPageProps('verify-email',await searchParams);
 return <AuthForm mode="verify-email" title="Verify your email" {...props}/>;
}
