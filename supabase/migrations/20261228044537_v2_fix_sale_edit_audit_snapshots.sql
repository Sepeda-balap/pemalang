DO $$
DECLARE d text; old_stmt text; new_stmt text;
BEGIN
 d:=pg_get_functiondef('public.rpc_admin_update_sale(uuid,text,date,uuid,jsonb,text,text)'::regprocedure);
 old_stmt:=$old$PERFORM private.write_audit(a,'sale.edited','sale',p_sale_id,
  jsonb_build_object('reason',trim(p_reason),'before',before_data,'after',after_data));$old$;
 new_stmt:=$new$INSERT INTO private.audit_logs(actor_profile_id,action,entity_type,entity_id,before_data,after_data,reason)
 VALUES(a,'sale.edited','sale',p_sale_id,before_data,after_data,trim(p_reason));$new$;
 IF position(old_stmt in d)=0 THEN RAISE EXCEPTION 'Original audit call not found'; END IF;
 d:=replace(d,old_stmt,new_stmt);
 EXECUTE d;
END $$;
