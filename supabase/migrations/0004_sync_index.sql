-- UC14: pull the operations changed since a cursor, ordered by (modifiedAt, id).
create index if not exists operations_changes_idx
  on public.operations (owner_id, business_id, ((data->>'modifiedAt')::bigint), id);
