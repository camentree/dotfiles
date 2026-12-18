\set ON_ERROR_STOP 1
begin;
set local session_replication_role = replica;
create temp table removed_orgs as select id from organizations where id in (24, 31, 32, 33);
create temp table removed_facilities as select id from facilities where org_id in (select id from removed_orgs);

create function pg_temp.orphans(apply boolean) returns table(constraint_label text, orphan_count bigint) language plpgsql as $$
declare item record; matched text; present text; cleared text; condition text; counted bigint;
begin
  for item in select * from pg_constraint where contype = 'f' and conparentid = 0 loop
    select string_agg(format('child.%I = parent.%I', child_column.attname, parent_column.attname), ' and '),
           string_agg(format('child.%I is not null', child_column.attname), ' and '),
           string_agg(format('%I = null', child_column.attname), ', ')
      into matched, present, cleared
      from unnest(item.conkey, item.confkey) as pair(child_number, parent_number)
      join pg_attribute child_column on child_column.attrelid = item.conrelid and child_column.attnum = pair.child_number
      join pg_attribute parent_column on parent_column.attrelid = item.confrelid and parent_column.attnum = pair.parent_number;
    condition := format('%s and not exists (select 1 from %s parent where %s)', present, item.confrelid::regclass, matched);
    if apply and item.confdeltype = 'n' then
      execute format('update %s child set %s where %s', item.conrelid::regclass, cleared, condition);
      get diagnostics counted = row_count;
    elsif apply then
      execute format('delete from %s child where %s', item.conrelid::regclass, condition);
      get diagnostics counted = row_count;
    else
      execute format('select count(*) from %s child where %s', item.conrelid::regclass, condition) into counted;
    end if;
    if counted > 0 then
      constraint_label := item.conrelid::regclass || '.' || item.conname;
      orphan_count := counted;
      return next;
    end if;
  end loop;
end $$;

do $$
declare item record; counted bigint;
begin
  if exists (select 1 from pg_temp.orphans(false)) then raise exception 'orphans before trimming'; end if;
  for item in select table_name, column_name from information_schema.columns join information_schema.tables using (table_schema, table_name)
    where table_schema = 'public' and table_type = 'BASE TABLE' and data_type in ('integer', 'bigint') and column_name in ('org_id', 'organization_id', 'facility_id') loop
    execute format('delete from %I where %I in (select id from %s)', item.table_name, item.column_name,
      case when item.column_name = 'facility_id' then 'removed_facilities' else 'removed_orgs' end);
  end loop;
  delete from organizations where id in (select id from removed_orgs);
  loop
    select coalesce(sum(orphan_count), 0) into counted from pg_temp.orphans(true);
    exit when counted = 0;
  end loop;
  if exists (select 1 from pg_temp.orphans(false)) then raise exception 'orphans after trimming'; end if;
end $$;

select setval('organizations_id_seq', greatest(99, (select max(id) from organizations)));
select setval('facilities_id_seq', greatest(999, (select max(id) from facilities)));
commit;
