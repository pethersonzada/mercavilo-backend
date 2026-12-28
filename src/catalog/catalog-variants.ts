import { BadRequestException } from '@nestjs/common';
import { normalizeSearch } from './catalog-normalization';

const groups: Record<string, Record<string, string[]>> = {
  arroz: {
    Branco: ['branco'],
    Integral: ['integral'],
    Parboilizado: ['parboilizado'],
    'Arbóreo': ['arboreo'],
  },
  feijao: {
    Carioca: ['carioca'],
    Preto: ['preto'],
    Fradinho: ['fradinho'],
    Branco: ['branco'],
  },
  leite: {
    Integral: ['integral'],
    Desnatado: ['desnatado'],
    Semidesnatado: ['semidesnatado'],
    'Sem lactose': ['sem lactose', 'zero lactose', 's/lactose'],
  },
  cafe: {
    'Torrado e moído': ['torrado', 'moido', 'po de cafe'],
    'Solúvel': ['soluvel'],
    'Em grãos': ['graos', 'grao'],
    'Cápsulas': ['capsula', 'capsulas'],
  },
  acai: {
    Tradicional: ['tradicional'],
    'Zero açúcar': ['zero acucar', 'sem acucar', 's/acucar'],
    'Com guaraná': ['guarana'],
  },
  refrigerante: {
    Cola: ['cola', 'coca', 'pepsi'],
    Guaraná: ['guarana'],
    Laranja: ['laranja'],
    Uva: ['uva'],
    'Limão': ['limao', 'limonada', 'sprite'],
  },
};

export function variantWhere(search: string, variant?: string) {
  if (variant === undefined) return {};
  if (typeof variant !== 'string' || variant.length > 60) {
    throw new BadRequestException('Tipo de produto inválido');
  }
  const normalized = normalizeSearch(search);
  const group = Object.keys(groups).find((key) => normalized.includes(key));
  const options = group ? groups[group] : undefined;
  if (!options || (variant !== 'Outros' && !Object.hasOwn(options, variant))) {
    throw new BadRequestException('Tipo de produto incompatível com a pesquisa');
  }
  const conditions = (aliases: string[]) =>
    aliases.map((alias) => ({ searchName: { contains: alias } }));
  if (variant === 'Outros') {
    return { NOT: { OR: conditions(Object.values(options).flat()) } };
  }
  return { OR: conditions(options[variant]) };
}
