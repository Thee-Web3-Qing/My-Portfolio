const eligible = (a) => `${a}.environment='live'
  AND ${a}.product='qing-workflow'
  AND ${a}.status='paid'
  AND ${a}.paid_at IS NOT NULL
  AND jsonb_typeof(${a}.configuration->'workflow_ids')='array'
  AND (${a}.configuration->'workflow_ids') @> '["qutline"]'::jsonb
  AND NOT EXISTS (SELECT 1 FROM public.qutline_revocations r WHERE r.order_ref=${a}.reference)`;

// query(text, params) must return an array of rows; Neon HTTP sql.query does so by default.
export function postgresStore(query) {
  const db=async (q,params)=>{const result=await query(q,params);return result.rows??result;};
  const one=async(q,p)=>(await db(q,p))[0];
  return {
    order:(email)=>one(`SELECT o.reference FROM public.workflow_orders o
      WHERE lower(o.customer_email)=$1 AND ${eligible('o')}
      ORDER BY o.paid_at DESC, o.reference LIMIT 1`,[email]),
    async rate(bucket,window,max) {
      return !!await one(`INSERT INTO public.qutline_rate_buckets AS b(bucket,window_id,count)
        VALUES ($1,$2,1)
        ON CONFLICT (bucket,window_id) DO UPDATE SET count=b.count+1 WHERE b.count<$3
        RETURNING count`,[bucket,window,max]);
    },
    putChallenge:({id,identity,digest,expires})=>db(`INSERT INTO public.qutline_otp (id,identity,digest,expires_at)
      VALUES ($1,$2,$3,$4)`,[id,identity,digest,expires]),
    async useChallenge({id,identity,digest,now,maxAttempts}) {
      const row=await one(`UPDATE public.qutline_otp SET attempts=attempts+1,
        consumed_at=CASE WHEN digest=$3 THEN $4::timestamptz ELSE NULL END
        WHERE id=$1 AND identity=$2 AND expires_at>$4 AND consumed_at IS NULL AND attempts<$5
        RETURNING (digest=$3) AS matched`,[id,identity,digest,now,maxAttempts]);
      return row?.matched===true;
    },
    putSession:({digest,buyer,email,expires})=>db(`INSERT INTO public.qutline_sessions
      (digest,buyer_id,email,expires_at) VALUES ($1,$2,$3,$4)`,[digest,buyer,email,expires]),
    session:(digest,now)=>one(`SELECT buyer_id,email FROM public.qutline_sessions WHERE digest=$1 AND expires_at>$2`,[digest,now]),
    async reserve({email,buyer,jti,issued,expires,max}) {
      const row=await one(`WITH entitlement AS MATERIALIZED (
          SELECT o.reference FROM public.workflow_orders o
          WHERE lower(o.customer_email)=$1 AND ${eligible('o')}
          ORDER BY o.paid_at DESC, o.reference LIMIT 1
        ),
        quota AS (
          INSERT INTO public.qutline_daily_usage AS u(day,buyer_id,count)
          SELECT ($4::timestamptz AT TIME ZONE 'UTC')::date,$2,1 FROM entitlement
          ON CONFLICT(day,buyer_id) DO UPDATE SET count=u.count+1 WHERE u.count<$6
          RETURNING buyer_id
        ),
        reservation AS (
          INSERT INTO public.qutline_reservations(jti,buyer_id,order_ref,expires_at)
          SELECT $3,q.buyer_id,e.reference,$5 FROM quota q CROSS JOIN entitlement e
          RETURNING jti
        )
        SELECT CASE WHEN EXISTS (SELECT 1 FROM reservation) THEN 'reserved'
                    WHEN EXISTS (SELECT 1 FROM entitlement) THEN 'quota'
                    ELSE 'not-entitled' END AS status`,[email,buyer,jti,issued,expires,max]);
      return row?.status;
    },
    async consume({sub,jti,now}) {
      return !!await one(`UPDATE public.qutline_reservations AS j SET consumed_at=$3
        WHERE j.jti=$1 AND j.buyer_id=$2 AND j.expires_at>$3 AND j.consumed_at IS NULL
        AND EXISTS (SELECT 1 FROM public.workflow_orders o WHERE o.reference=j.order_ref AND ${eligible('o')})
        RETURNING j.jti`,[jti,sub,now]);
    }
  };
}
