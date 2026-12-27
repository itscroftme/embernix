import 'server-only';
type Guild={id:string;name:string};
type Role={id:string;name:string;managed:boolean;position:number};
type Channel={id:string;name:string;type:number};
async function discord<T>(path:string):Promise<T>{
 const token=process.env.DISCORD_BOT_TOKEN;
 if(!token)throw new Error('Bot token is not configured.');
 const response=await fetch('https://discord.com/api/v10'+path,{headers:{Authorization:`Bot ${token}`},cache:'no-store',signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw new Error(`Discord request failed (${response.status}).`);
 return await response.json() as T;
}
export async function discordInventory(id:string){
 if(!/^\d{17,20}$/.test(id))throw new Error('Invalid server ID.');
 const [bot,guild,roles,channels]=await Promise.all([discord<{id:string;username:string}>('/users/@me'),discord<Guild>(`/guilds/${id}`),discord<Role[]>(`/guilds/${id}/roles`),discord<Channel[]>(`/guilds/${id}/channels`)]);
 return {bot,guild,roles:roles.filter(r=>r.id!==id).sort((a,b)=>b.position-a.position),channels:channels.filter(c=>[0,5,15,16].includes(c.type)),categories:channels.filter(c=>c.type===4)};
}

export async function assignableDiscordRoles(id:string){
 const inventory=await discordInventory(id);
 const member=await discord<{roles:string[]}>(`/guilds/${id}/members/${inventory.bot.id}`);
 const highest=Math.max(0,...inventory.roles.filter(r=>member.roles.includes(r.id)).map(r=>r.position));
 return inventory.roles.filter(r=>!r.managed&&r.position<highest);
}
