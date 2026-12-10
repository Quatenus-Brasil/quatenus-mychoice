import { z } from "zod";
import { USER_SECTORS } from "../constants/userSectors.js";

const createUserSchema = z
  .object({
    active: z.boolean("Ativo deve ser verdadeiro ou falso"),
    name: z.string("Nome precisa ser uma String").trim().min(1, "Nome é obrigatório"),
    email: z.string("Email precisa ser uma String").trim().toLowerCase().email("Email inválido"),
    password: z.string("Senha precisa ser uma String").trim().min(6, "Senha deve ter no mínimo 6 caracteres"),
    sector: z.enum(USER_SECTORS, "Setor inválido"),
    admin: z.boolean("Admin deve ser verdadeiro ou falso"),
    manager: z.boolean("Gestão deve ser verdadeiro ou falso"),
  })
  .strict(); 

const loginSchema = z
  .object({
    email: createUserSchema.shape.email,
    password: z.string("Senha precisa ser uma String").min(1, "Senha é obrigatória"),
    rememberMe: z.boolean("Lembrar de mim deve ser verdadeiro ou falso").optional(),
  })
  .strict();

const editUserSchema = createUserSchema.partial().refine((data) => Object.keys(data).length > 0, {
  message: "Pelo menos um campo deve ser fornecido para atualização",
});

const changePasswordSchema = z
  .object({
    currentPassword: z.string("Senha atual precisa ser uma String").trim().min(6, "Senha atual deve ter no mínimo 6 caracteres"),
    newPassword: z.string("Nova senha precisa ser uma String").trim().min(6, "Nova senha deve ter no mínimo 6 caracteres"),
  })
  .strict();

export { createUserSchema, loginSchema, editUserSchema, changePasswordSchema };