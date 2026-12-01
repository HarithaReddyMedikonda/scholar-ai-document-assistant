create table if not exists public.documents (
    id uuid primary key,
    user_id uuid not null references auth.users(id) on delete cascade,
    display_name text not null check (char_length(display_name) between 1 and 255),
    original_filename text not null check (char_length(original_filename) between 1 and 255),
    file_size bigint not null check (file_size > 0),
    page_count integer not null check (page_count > 0),
    chunk_count integer not null check (chunk_count > 0),
    status text not null default 'ready' check (status in ('processing', 'ready', 'failed')),
    storage_path text not null unique,
    check (storage_path like (user_id::text || '/%')),
    created_at timestamptz not null default now()
);

create table if not exists public.document_chunks (
    id uuid primary key,
    document_id uuid not null references public.documents(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    page_number integer not null check (page_number > 0),
    chunk_text text not null,
    embedding jsonb not null check (jsonb_typeof(embedding) = 'array'),
    created_at timestamptz not null default now()
);

create table if not exists public.conversations (
    id uuid primary key default gen_random_uuid(),
    document_id uuid not null references public.documents(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    title text not null default 'New chat' check (char_length(title) between 1 and 120),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.messages (
    id uuid primary key default gen_random_uuid(),
    conversation_id uuid not null references public.conversations(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    role text not null check (role in ('user', 'assistant')),
    content text not null,
    sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
    created_at timestamptz not null default now()
);

create index if not exists documents_user_created_idx
    on public.documents(user_id, created_at desc);
create index if not exists chunks_document_user_idx
    on public.document_chunks(document_id, user_id, created_at, id);
create index if not exists conversations_user_updated_idx
    on public.conversations(user_id, updated_at desc);
create index if not exists messages_conversation_created_idx
    on public.messages(conversation_id, created_at, id);

alter table public.documents enable row level security;
alter table public.document_chunks enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

drop policy if exists "Users manage their documents" on public.documents;
create policy "Users manage their documents" on public.documents
    for all to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));

drop policy if exists "Users read their document chunks" on public.document_chunks;
create policy "Users read their document chunks" on public.document_chunks
    for select to authenticated
    using (user_id = (select auth.uid()));

drop policy if exists "Users insert chunks for their documents" on public.document_chunks;
create policy "Users insert chunks for their documents" on public.document_chunks
    for insert to authenticated
    with check (
        user_id = (select auth.uid())
        and exists (
            select 1 from public.documents d
            where d.id = document_id and d.user_id = (select auth.uid())
        )
    );

drop policy if exists "Users manage their conversations" on public.conversations;
create policy "Users manage their conversations" on public.conversations
    for all to authenticated
    using (user_id = (select auth.uid()))
    with check (
        user_id = (select auth.uid())
        and exists (
            select 1 from public.documents d
            where d.id = document_id and d.user_id = (select auth.uid())
        )
    );

drop policy if exists "Users read their messages" on public.messages;
create policy "Users read their messages" on public.messages
    for select to authenticated
    using (user_id = (select auth.uid()));

drop policy if exists "Users insert messages into their conversations" on public.messages;
create policy "Users insert messages into their conversations" on public.messages
    for insert to authenticated
    with check (
        user_id = (select auth.uid())
        and exists (
            select 1 from public.conversations c
            where c.id = conversation_id and c.user_id = (select auth.uid())
        )
    );

grant select, insert, update, delete on public.documents to authenticated;
grant select, insert on public.document_chunks to authenticated;
grant select, insert, update, delete on public.conversations to authenticated;
grant select, insert on public.messages to authenticated;

create or replace function public.touch_conversation_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    update public.conversations
    set updated_at = now()
    where id = new.conversation_id;
    return new;
end;
$$;

drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation
    after insert on public.messages
    for each row execute function public.touch_conversation_updated_at();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scholar-documents', 'scholar-documents', false, 20971520, array['application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users access their Scholar PDFs" on storage.objects;
create policy "Users access their Scholar PDFs" on storage.objects
    for select to authenticated
    using (
        bucket_id = 'scholar-documents'
        and (storage.foldername(name))[1] = (select auth.uid())::text
    );

drop policy if exists "Users upload their Scholar PDFs" on storage.objects;
create policy "Users upload their Scholar PDFs" on storage.objects
    for insert to authenticated
    with check (
        bucket_id = 'scholar-documents'
        and (storage.foldername(name))[1] = (select auth.uid())::text
    );

drop policy if exists "Users update their Scholar PDFs" on storage.objects;
create policy "Users update their Scholar PDFs" on storage.objects
    for update to authenticated
    using (
        bucket_id = 'scholar-documents'
        and (storage.foldername(name))[1] = (select auth.uid())::text
    )
    with check (
        bucket_id = 'scholar-documents'
        and (storage.foldername(name))[1] = (select auth.uid())::text
    );

drop policy if exists "Users delete their Scholar PDFs" on storage.objects;
create policy "Users delete their Scholar PDFs" on storage.objects
    for delete to authenticated
    using (
        bucket_id = 'scholar-documents'
        and (storage.foldername(name))[1] = (select auth.uid())::text
    );
