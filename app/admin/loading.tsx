import { Loader } from '@/components/loader';
import '@/components/dashboard-loader.css';

export default function Loading() {
  return <div className="dashboard-route-loading"><Loader size="lg" label="Loading administration" /></div>;
}
