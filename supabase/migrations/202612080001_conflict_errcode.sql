-- 버전 충돌 에러 코드를 40001 → PT409 로 바꾼다.
-- PostgREST 는 40001(serialization_failure)을 일시적 충돌로 보고 같은 요청을 끝없이 다시 실행한다.
-- 버전 충돌은 다시 실행해도 결과가 같으므로 1초마다 에러가 쌓이고 CPU 를 잡아먹었다.
-- PT409 는 PostgREST 가 재시도하지 않고 HTTP 409 로 바로 돌려준다 (응답 code 도 "PT409").
-- 배포된 함수 본문을 그대로 두고 에러 코드만 바꾸려고, 현재 정의를 읽어 치환한다.
do $$
declare
  sig text;
  fn regprocedure;
  def text;
begin
  foreach sig in array array[
    'public.save_my_book(uuid,integer,jsonb,jsonb)',
    'public.admin_update_order(uuid,integer,text,text,text,text)'
  ] loop
    fn := to_regprocedure(sig);
    if fn is null then continue; end if;
    def := pg_get_functiondef(fn);
    if position('errcode=''40001''' in def) = 0 then continue; end if;
    execute replace(def, 'errcode=''40001''', 'errcode=''PT409''');
  end loop;
end $$;
