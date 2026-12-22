import {AuthForm} from '@/components/auth-form';
export const metadata={title:'Forgot password?'};
export default async function Page({searchParams}:{searchParams:Promise<{next?:string;email?:string;error?:string;reset?:string}>}){const q=await searchParams;return <AuthForm mode="forgot-password" title="Forgot password?" next={q.next||'/account'} email={q.email||''} initialMessage={q.error==='invalid-link'?'This verification or reset link is invalid or expired.':q.reset==='1'?'Password reset successfully. Sign in again.':''}/>}
