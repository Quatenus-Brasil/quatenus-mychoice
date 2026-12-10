import { useId, useState } from "react";
import { USER_SECTORS } from "../config/users";
import "./UserForm.css";

const getInitialForm = (initialValues) => ({
  active: initialValues.active ?? true,
  name: initialValues.name ?? "",
  email: initialValues.email ?? "",
  password: "",
  passwordConfirmation: "",
  sector: initialValues.sector ?? "",
  admin: initialValues.admin ?? false,
  manager: initialValues.manager ?? false,
});

const UserForm = ({
  initialValues,
  mode,
  isSubmitting,
  errorMessage,
  isOwnUser = false,
  onCancel,
  onSubmit,
}) => {
  const id = useId();
  const [form, setForm] = useState(() => getInitialForm(initialValues));
  const [invalidFields, setInvalidFields] = useState({});
  const isCreating = mode === "create";

  const setField = (event) => {
    const { name, type, checked, value } = event.target;
    const nextValue = type === "checkbox" ? checked : value;

    if (name === "password" || name === "passwordConfirmation") {
      event.target.setCustomValidity("");
      event.target.form?.elements.passwordConfirmation?.setCustomValidity("");
    }

    setForm((current) => ({ ...current, [name]: nextValue }));
    setInvalidFields((current) => (current[name] ? { ...current, [name]: false } : current));
  };

  const syncInvalidState = (field, target) => {
    const invalid = target.matches(":user-invalid");
    setInvalidFields((current) => (current[field] === invalid ? current : { ...current, [field]: invalid }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const confirmationInput = event.currentTarget.elements.passwordConfirmation;

    confirmationInput.setCustomValidity(
      form.password !== form.passwordConfirmation ? "A confirmação deve ser igual à nova senha." : "",
    );

    if (!event.currentTarget.reportValidity()) return;

    const { passwordConfirmation: _passwordConfirmation, ...values } = form;
    const payload = {
      ...values,
      name: values.name.trim(),
      email: values.email.trim().toLowerCase(),
    };

    if (!isCreating && !payload.password) {
      delete payload.password;
    }

    onSubmit(payload);
  };

  const fieldProps = (name) => ({
    name,
    value: form[name],
    onChange: setField,
    onBlur: (event) => syncInvalidState(name, event.target),
    onInvalid: (event) => syncInvalidState(name, event.target),
    "aria-invalid": invalidFields[name] ?? false,
  });

  return (
    <form className="user-form" onSubmit={handleSubmit} noValidate={false} method="post">
      <div className="user-form-fields">
        <div className="user-form-field">
          <label htmlFor={`${id}-name`}>
            Nome <span aria-hidden="true">*</span>
          </label>
          <input id={`${id}-name`} {...fieldProps("name")} type="text" autoComplete="name" required autoFocus />
        </div>

        <div className="user-form-field">
          <label htmlFor={`${id}-email`}>
            E-mail <span aria-hidden="true">*</span>
          </label>
          <input
            id={`${id}-email`}
            {...fieldProps("email")}
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck="false"
            required
          />
        </div>

        <div className="user-form-field user-form-field-wide">
          <label htmlFor={`${id}-sector`}>
            Setor <span aria-hidden="true">*</span>
          </label>
          <select id={`${id}-sector`} {...fieldProps("sector")} required>
            <option value="">Selecione um setor</option>
            {USER_SECTORS.map((sector) => (
              <option key={sector} value={sector}>
                {sector}
              </option>
            ))}
          </select>
        </div>

        <div className="user-form-field">
          <label htmlFor={`${id}-password`}>
            {isCreating ? "Senha " : "Nova senha"}
            {isCreating && <span aria-hidden="true">*</span>}
          </label>
          <input
            id={`${id}-password`}
            {...fieldProps("password")}
            type="password"
            minLength="6"
            autoComplete="new-password"
            aria-describedby={`${id}-password-help`}
            required={isCreating}
          />
          <small id={`${id}-password-help`}>
            {isCreating ? "Mínimo de 6 caracteres." : "Deixe em branco para manter a senha atual."}
          </small>
        </div>

        <div className="user-form-field">
          <label htmlFor={`${id}-password-confirmation`}>
            Confirmar senha
            {isCreating && <span aria-hidden="true"> *</span>}
          </label>
          <input
            id={`${id}-password-confirmation`}
            {...fieldProps("passwordConfirmation")}
            type="password"
            minLength="6"
            autoComplete="new-password"
            required={isCreating}
          />
        </div>

        <fieldset className="user-form-permissions user-form-field-wide">
          <legend>Acesso do usuário</legend>

          <label className="user-form-checkbox" htmlFor={`${id}-active`}>
            <input
              id={`${id}-active`}
              name="active"
              type="checkbox"
              checked={form.active}
              onChange={setField}
              disabled={isOwnUser}
            />
            <span>
              <strong>Usuário ativo</strong>
              <small>{isOwnUser ? "Você não pode inativar a própria conta." : "Permite que o usuário acesse a plataforma."}</small>
            </span>
          </label>

          <label className="user-form-checkbox" htmlFor={`${id}-manager`}>
            <input id={`${id}-manager`} name="manager" type="checkbox" checked={form.manager} onChange={setField} />
            <span>
              <strong>Gestão</strong>
              <small>Habilita permissões de gestão conforme o setor.</small>
            </span>
          </label>

          <label className="user-form-checkbox" htmlFor={`${id}-admin`}>
            <input id={`${id}-admin`} name="admin" type="checkbox" checked={form.admin} onChange={setField} />
            <span>
              <strong>Administrador</strong>
              <small>Total acesso à plataforma.</small>
            </span>
          </label>
        </fieldset>
      </div>

      {errorMessage && (
        <p className="user-form-error" role="alert">
          {errorMessage}
        </p>
      )}

      <div className="user-form-actions">
        <button type="button" className="users-button users-button-secondary" onClick={onCancel} disabled={isSubmitting}>
          Cancelar
        </button>
        <button type="submit" className="users-button users-button-primary" disabled={isSubmitting}>
          {isSubmitting ? (isCreating ? "Criando..." : "Salvando...") : isCreating ? "Criar usuário" : "Salvar alterações"}
        </button>
      </div>
    </form>
  );
};

export default UserForm;
