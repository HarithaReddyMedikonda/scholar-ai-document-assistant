drop policy if exists "Users insert messages into their conversations"
    on public.messages;

create policy "Users insert messages into their conversations"
    on public.messages
    for insert
    to authenticated
    with check (
        role = 'user'
        and user_id = (select auth.uid())
        and exists (
            select 1
            from public.conversations c
            where c.id = conversation_id
              and c.user_id = (select auth.uid())
        )
    );

grant insert on public.messages to service_role;
