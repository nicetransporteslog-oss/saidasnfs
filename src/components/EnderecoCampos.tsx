import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EditorEndereco } from "@/lib/enderecos-editor";

/** Campos do cadastro de endereço, compartilhados pela aba Endereços e pela rota. */
export function EnderecoCampos({
  editor,
  onChange,
}: {
  editor: EditorEndereco;
  onChange: (campo: keyof EditorEndereco, valor: string) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="space-y-1 sm:col-span-2">
        <Label htmlFor="endereco-nome">Nome</Label>
        <Input id="endereco-nome" value={editor.local} onChange={(evento) => onChange("local", evento.target.value)} placeholder="Nome do local de entrega" />
      </div>
      <div className="space-y-1 sm:col-span-2">
        <Label htmlFor="endereco-fantasia">Nome fantasia</Label>
        <Input id="endereco-fantasia" value={editor.fantasia} onChange={(evento) => onChange("fantasia", evento.target.value)} placeholder="Opcional" />
      </div>
      <div className="space-y-1 sm:col-span-2">
        <Label htmlFor="endereco-rua">Endereço</Label>
        <Input id="endereco-rua" value={editor.endereco} onChange={(evento) => onChange("endereco", evento.target.value)} placeholder="Rua, número e complemento" />
      </div>
      <div className="space-y-1">
        <Label htmlFor="endereco-bairro">Bairro</Label>
        <Input id="endereco-bairro" value={editor.bairro} onChange={(evento) => onChange("bairro", evento.target.value)} placeholder="Bairro" />
      </div>
      <div className="space-y-1">
        <Label htmlFor="endereco-cidade">Cidade</Label>
        <Input id="endereco-cidade" value={editor.cidade} onChange={(evento) => onChange("cidade", evento.target.value)} placeholder="Cidade" />
      </div>
      <div className="space-y-1">
        <Label htmlFor="endereco-uf">UF</Label>
        <Input id="endereco-uf" value={editor.uf} onChange={(evento) => onChange("uf", evento.target.value)} placeholder="SP" maxLength={2} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="endereco-cep">CEP</Label>
        <Input id="endereco-cep" value={editor.cep} onChange={(evento) => onChange("cep", evento.target.value)} placeholder="00000-000" />
      </div>
      <div className="space-y-1 sm:col-span-2">
        <Label htmlFor="endereco-telefone">Telefone</Label>
        <Input id="endereco-telefone" value={editor.telefone} onChange={(evento) => onChange("telefone", evento.target.value)} placeholder="(11) 99999-9999" />
      </div>
    </div>
  );
}
