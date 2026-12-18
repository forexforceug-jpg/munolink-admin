import { useEffect, useMemo, useState } from 'react';
import { db } from '../lib/db';
import { isStaffRole, roleLabel } from '../lib/staff';

export function useStaffDirectory() {
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data, error } = await db('users')
          .select('id,full_name,email,role')
          .order('full_name', { ascending: true })
          .limit(2000);
        if (error) throw new Error(error.message);
        const list = (data || [])
          .filter(
            (member) =>
              member.role === 'super_admin' || isStaffRole(member.role)
          )
          .map((member) => ({
            ...member,
            roleName: roleLabel(member.role),
          }));
        if (active) setStaff(list);
      } catch {
        if (active) setStaff([]);
      }
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const names = useMemo(
    () => staff.map((member) => member.full_name).filter(Boolean),
    [staff]
  );

  const options = useMemo(
    () =>
      staff.map((member) => ({
        value: member.id,
        label: `${member.full_name || member.email} · ${member.roleName}`,
      })),
    [staff]
  );

  return { staff, names, options, loading };
}

export function usePartnerDirectory() {
  const [partners, setPartners] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data, error } = await db('company_partners')
          .select('id,name,partner_type,status')
          .order('name', { ascending: true })
          .limit(500);
        if (error) throw new Error(error.message);
        if (active) setPartners(data || []);
      } catch {
        if (active) setPartners([]);
      }
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const names = useMemo(
    () => partners.map((partner) => partner.name).filter(Boolean),
    [partners]
  );

  return { partners, names, loading };
}
