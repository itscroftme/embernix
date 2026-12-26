-- Read-only: run AFTER 032_payment_reliability.sql. No secret values or mutations.
select environment as database_payment_environment from public.payment_environment_config;
select provider,provider_environment,status,currency,count(*) as orders,
       round(sum(total_cents)::numeric/100,2) as order_value
from public.orders group by 1,2,3,4 order by 1,2,3,4;
select o.id as order_id,p.username, o.provider,o.provider_environment,o.status,
       o.payment_provider_status as provider_status,
       o.checkout_reference,o.provider_reference,
       round(o.total_cents::numeric/100,2) as total,o.currency,
       o.created_at, o.payment_checked_at,o.payment_next_check_at,o.payment_check_count,
       o.payment_review,o.payment_check_error,
       case when o.status='paid' then 'Fulfilled payment'
            when o.status in ('cancelled','expired') then 'Closed unpaid checkout'
            when o.status in ('refunded','disputed') then 'Reversed or disputed'
            when o.payment_review is not null then 'Manual review'
            when o.payment_check_error is not null then 'Provider verification blocked'
            when o.checkout_reference is null and o.status='pending' then 'Checkout creation unconfirmed'
            when o.status='pending' then 'Awaiting provider confirmation'
            else 'See order details' end as diagnosis
from public.orders o left join public.profiles p on p.id=o.user_id
where o.provider in ('paddle','whop') order by o.created_at desc;
select o.id as order_id,o.status,o.provider_environment,i.title as item,
       case when i.addon_id is not null then 'Add-on' else 'Product' end as item_type,
       i.revoked_at,p.active as product_ownership,p.order_id as ownership_order_id,
       case when i.revoked_at is not null or o.status<>'paid' then false
            when i.addon_id is null then coalesce(p.active,false)
            else exists(select 1 from public.software_addons a join public.purchases bp
                  on bp.product_id=a.product_id and bp.user_id=o.user_id and bp.active
                  where a.id=i.addon_id and a.deleted_at is null) end as item_entitlement
from public.orders o join public.order_items i on i.order_id=o.id
left join public.purchases p on p.user_id=o.user_id and p.product_id=i.product_id
where o.provider in ('paddle','whop') order by o.created_at desc,i.title;
select provider,event_id,processed_at from public.payment_events order by processed_at desc limit 100;
