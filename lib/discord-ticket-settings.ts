export const categoryDefaults=[
 {value:'general',label:'General inquiry',description:'General questions and pre-sale inquiries.',enabled:true,emoji:''},
 {value:'technical',label:'Product / technical support',description:'Installation, configuration and product issues.',enabled:true,emoji:''},
 {value:'billing',label:'Billing & payments',description:'Purchases, payment issues and refunds.',enabled:true,emoji:''},
 {value:'downloads',label:'Downloads & access',description:'Product access, licenses and downloads.',enabled:true,emoji:''}
];
export const ticketSwitches=[
 ['enabled','Enable Discord tickets','Allow new tickets through the Discord panel.'],
 ['allow_guests','Allow guests','Customers may open tickets without linking their Embernix account.'],
 ['website_sync','Mirror website tickets','Create private Discord channels for new website tickets. Existing channels remain connected.'],
 ['customer_close','Customers can close','Allow customers to close their own Discord tickets.'],
 ['customer_reopen','Customers can reopen','Allow reopening from an existing Discord channel.'],
 ['attachments','Screenshot attachments','Allow one PNG, JPEG or WebP image per reply, up to 2 MB.'],
 ['notify_staff','Staff website notifications','Notify website administrators about new tickets and customer activity.'],
 ['notify_customer','Customer website notifications','Notify linked customers about support replies and status changes.'],
 ['auto_archive','Delete closed channels automatically','Remove closed Discord channels after the retention period. Website transcripts remain.']
] as const;
export const ticketDefaults={
 enabled:false,panel_channel_id:'',open_category_id:'',closed_category_id:'',staff_role_ids:[] as string[],max_open:3,channel_prefix:'ticket',
 allow_guests:true,website_sync:true,customer_close:true,customer_reopen:true,attachments:true,notify_staff:true,notify_customer:true,auto_archive:false,retention_hours:24,
 panel_title:'Embernix Support',panel_description:'Need assistance with our products or your account? Open a support ticket and our team will assist you.',
 accent:'#A78BFA',categories:categoryDefaults
};
export type TicketSettings=typeof ticketDefaults;
export const ticketEmoji=['','💬','🛠️','💳','📦','❓','📥'];
