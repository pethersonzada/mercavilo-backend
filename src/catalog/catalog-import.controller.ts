import { Body, Controller, Get, Headers, HttpCode, Post, Res, UnauthorizedException, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';

import { PrismaService } from '../prisma/prisma.service';

type Row = { id: string; descricao_original: string; nome_busca: string; gtin?: string | null; categoria: string; subcategoria?: string; marca?: string | null; quantidade?: string | null; unidade?: string | null; origem: string };
function slug(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
function authorized(token: string | undefined, secret: string | undefined): boolean {
  if (!secret || secret.length < 32 || !token) return false;
  const a = Buffer.from(token); const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
@Controller('admin/catalog-import')
export class CatalogImportController {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}
  private guard(token?: string) {
    if (!this.config.get<string>('CATALOG_IMPORT_TOKEN')) throw new ServiceUnavailableException('Importação desativada');
    if (!authorized(token, this.config.get<string>('CATALOG_IMPORT_TOKEN'))) throw new UnauthorizedException();
  }
  @Get()
  page(@Res() response: { type(contentType: string): { send(content: string): void } }) {
    if (!this.config.get<string>('CATALOG_IMPORT_TOKEN')) throw new ServiceUnavailableException('Importação desativada');
    response.type('html').send(PAGE);
  }
  @Post('batch')
  @HttpCode(200)
  async batch(@Headers('x-import-token') token: string | undefined, @Body() body: { rows?: Row[] }) {
    this.guard(token);
    if (!body || !Array.isArray(body.rows) || body.rows.length < 1 || body.rows.length > 100) throw new BadRequestException('Lote inválido (1 a 100)');
    let created = 0, skipped = 0;
    for (const row of body.rows) {
      if (!row || typeof row.id !== 'string' || row.id.length > 150 || typeof row.descricao_original !== 'string' || !row.descricao_original.trim() || row.descricao_original.length > 500 || typeof row.nome_busca !== 'string' || typeof row.categoria !== 'string' || !row.categoria.trim() || typeof row.origem !== 'string' || row.origem !== 'novo-atacarejo') throw new BadRequestException('Registro inválido');
      if (row.marca != null && (typeof row.marca !== 'string' || row.marca.length > 150)) throw new BadRequestException('Marca inválida');
      if (row.gtin && (!/^\d{8,14}$/.test(row.gtin) || row.id !== 'gtin:' + row.gtin.padStart(14, '0'))) throw new BadRequestException('GTIN inválido');
      if (!row.gtin && !row.id.startsWith('local:')) throw new BadRequestException('Identificador inválido');
      const existing = await this.prisma.productSource.findUnique({ where: { source_externalKey: { source: row.origem, externalKey: row.id } } });
      if (existing) { skipped++; continue; }
      const categoryName = row.categoria.trim();
      const categorySlug = slug(categoryName);
      if (!categorySlug) throw new BadRequestException('Categoria inválida');
      const category = await this.prisma.category.upsert({ where: { slug: categorySlug }, create: { name: categoryName, slug: categorySlug }, update: {} });
      let categoryId = category.id;
      if (row.subcategoria?.trim()) {
        const subName = row.subcategoria.trim();
        const subSlug = categorySlug + '--' + slug(subName);
        const sub = await this.prisma.category.upsert({ where: { slug: subSlug }, create: { name: subName, slug: subSlug, parentId: category.id }, update: {} });
        categoryId = sub.id;
      }
      const brandName = row.marca?.trim();
      const brandSlug = brandName ? slug(brandName) : '';
      if (brandName && !brandSlug) throw new BadRequestException('Marca inválida');
      const gtin = row.gtin ? row.gtin.padStart(14, '0') : undefined;
      if (gtin && await this.prisma.productBarcode.findUnique({ where: { gtin } })) { skipped++; continue; }
      const quantity = row.quantidade ? Number(row.quantidade) : null;
      if (quantity !== null && (!Number.isFinite(quantity) || quantity <= 0)) throw new BadRequestException('Quantidade inválida');
      const brand = brandName ? await this.prisma.brand.upsert({ where: { slug: brandSlug }, create: { name: brandName, slug: brandSlug }, update: {} }) : null;
      await this.prisma.product.create({ data: {
        name: row.descricao_original.trim(), searchName: row.nome_busca.trim(),
        quantity: quantity === null ? null : String(quantity), unit: row.unidade || null, categoryId, brandId: brand?.id,
        sources: { create: { source: row.origem, externalKey: row.id, originalName: row.descricao_original } },
        ...(gtin ? { barcodes: { create: { gtin } } } : {}),
      } });
      created++;
    }
    return { created, skipped, received: body.rows.length };
  }
}
const PAGE = `<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>Mercavilo | Importação</title><style>body{font:16px system-ui;max-width:620px;margin:32px auto;padding:16px}input,button{display:block;margin:14px 0;padding:12px;max-width:100%;box-sizing:border-box;width:100%}pre{white-space:pre-wrap}</style><h1>Importação do catálogo</h1><p>Selecione catalogo.csv e informe o token administrativo configurado no Render. Mantenha esta página aberta até concluir.</p><input id="token" type="password" placeholder="Token administrativo" autocomplete="off"><input id="file" type="file" accept=".csv,text/csv"><button id="run">Importar / retomar</button><pre id="status"></pre><script>
const status=document.getElementById('status'),button=document.getElementById('run');
function parseCSV(text){const rows=[];let fields=[],field='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++}else if(c==='"')quoted=false;else field+=c}else if(c==='"')quoted=true;else if(c===','){fields.push(field);field=''}else if(c==='\\n'){fields.push(field.replace(/\\r$/,''));rows.push(fields);fields=[];field=''}else field+=c}if(quoted)throw Error('CSV com aspas incompletas');if(field||fields.length){fields.push(field);rows.push(fields)}const headers=rows.shift();return rows.filter(r=>r.some(Boolean)).map((r,i)=>{if(r.length!==headers.length)throw Error('Colunas inválidas na linha '+(i+2));return Object.fromEntries(headers.map((h,j)=>[h,r[j]]))})}
button.onclick=async()=>{button.disabled=true;try{const file=document.getElementById('file').files[0],token=document.getElementById('token').value;if(!file||!token)throw Error('Informe arquivo e token');const rows=parseCSV(await file.text());if(rows.length!==70281)throw Error('Esperados 70.281 registros, recebidos '+rows.length);if(!rows.every(r=>Object.prototype.hasOwnProperty.call(r,'marca')))throw Error('CSV sem coluna marca; importação interrompida para evitar perda de marcas');let created=0,skipped=0;for(let i=0;i<rows.length;i+=100){const response=await fetch(location.pathname+'/batch',{method:'POST',headers:{'Content-Type':'application/json','x-import-token':token},body:JSON.stringify({rows:rows.slice(i,i+100)})});if(!response.ok)throw Error('Lote '+(i/100+1)+': HTTP '+response.status+' '+await response.text());const result=await response.json();created+=result.created;skipped+=result.skipped;status.textContent=(i+result.received)+'/'+rows.length+' | novos: '+created+' | existentes: '+skipped}status.textContent+='\\nImportação concluída. Confira contagens no Neon.'}catch(e){status.textContent+='\\nERRO: '+e.message+'\\nÉ seguro reiniciar a importação.'}finally{button.disabled=false}};
</script></html>`;
