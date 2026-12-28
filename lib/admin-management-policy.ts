export const managementActions={
 products:['publish','unpublish','delete'], categories:['delete'], releases:['delete'],
 addons:['publish','unpublish','delete'], reviews:['show','hide','delete'],
 coupons:['activate','deactivate','delete'], pages:['publish','unpublish','delete'],
 blog_posts:['publish','unpublish','delete'], blog_tags:['delete'],
 kb_articles:['publish','unpublish','delete'], kb_categories:['publish','unpublish','delete'],
 announcements:['archive','delete'], notifications:['delete'],
 licenses:['revoke','restore'],
 ticket_history:['hide'],
 tickets:['close','reopen','claim','unclaim','delete'],
} as const;
export type ManagedKind=keyof typeof managementActions;
export type ManagementAction=typeof managementActions[ManagedKind][number];
export const managementLimit=100;
export function permittedAction(kind:string,action:string):boolean{
 return Object.hasOwn(managementActions,kind)&&(managementActions[kind as ManagedKind] as readonly string[]).includes(action);
}
