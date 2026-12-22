import { Alert, AlertDescription } from "@va/shared/components/ui/alert";
import { Button } from "@va/shared/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@va/shared/components/ui/card";
import {
    Field,
    FieldError,
    FieldGroup,
    FieldLabel,
} from "@va/shared/components/ui/field";
import { Input } from "@va/shared/components/ui/input";
import { UNIVERSITY_NAME } from "@va/shared/config";
import { isApiError } from "@va/shared/lib/api-client";
import { logger } from "@va/shared/lib/logger";
import { type JSX, useCallback, useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { useAuth } from "../contexts/auth-context";
import {
    fetchAuthConfig,
    getMicrosoftBrowserSsoStartUrl,
    loginUser,
    registerUser,
} from "../lib/api";
import { getAuthFormErrorMessage } from "../lib/error-message";

interface FormState {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    registration_token: string;
}

type Mode = "login" | "register";

const initialFormState = (): FormState => ({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    registration_token: "",
});

const getInitialMicrosoftSsoError = (): string | undefined => {
    const currentUrl = new URL(window.location.href);
    return currentUrl.searchParams.get("auth_error") === "microsoft_sso"
        ? `Microsoft sign in did not complete. Use an approved ${UNIVERSITY_NAME} account or try again.`
        : undefined;
};

const signInWithMicrosoft = (): void => {
    const currentUrl = new URL(window.location.href);
    currentUrl.searchParams.delete("auth_error");
    const returnTo = `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`;
    window.location.assign(getMicrosoftBrowserSsoStartUrl(returnTo));
};

export const AuthPage = (): JSX.Element => {
    const {
        authenticate,
        authError,
        clearAuthError,
        sessionExpired,
        signInWithTeamsSso,
        teamsAuthMode,
        teamsSsoEnabled,
        teamsSsoLoading,
    } = useAuth();
    const [mode, setMode] = useState<Mode>("login");
    const [error, setError] = useState<string | undefined>(
        getInitialMicrosoftSsoError,
    );
    const [browserMicrosoftSsoEnabled, setBrowserMicrosoftSsoEnabled] =
        useState(false);
    const [passwordRegistrationEnabled, setPasswordRegistrationEnabled] =
        useState(false);
    const form = useForm<FormState>({
        defaultValues: initialFormState(),
    });
    const { isSubmitting } = form.formState;
    const activeMode = sessionExpired ? "login" : mode;
    const teamsOnlyMode =
        activeMode === "login" &&
        teamsSsoEnabled &&
        teamsAuthMode !== "outside";
    const displayedError = error ?? authError;

    const validatePasswords = useCallback(
        (values: FormState): string | undefined => {
            const validationMessages =
                activeMode === "register"
                    ? [
                          values.password !== values.confirmPassword &&
                              "Passwords do not match",
                          values.password.length < 12 &&
                              "Password must be at least 12 characters",
                          !/[A-Z]/u.test(values.password) &&
                              "Password must include at least one uppercase letter",
                          !/[a-z]/u.test(values.password) &&
                              "Password must include at least one lowercase letter",
                          !/\d/u.test(values.password) &&
                              "Password must include at least one number",
                      ]
                    : [];

            return validationMessages.find(
                (message): message is string => typeof message === "string",
            );
        },
        [activeMode],
    );

    const title = useMemo(
        () =>
            teamsOnlyMode
                ? "Continue in Microsoft Teams"
                : activeMode === "login"
                  ? "Sign in to continue"
                  : "Register with registration token",
        [activeMode, teamsOnlyMode],
    );

    const helperText = useMemo(
        () =>
            teamsOnlyMode
                ? "Use your Microsoft Teams account to sign in to the internal app."
                : activeMode === "login"
                  ? browserMicrosoftSsoEnabled
                      ? `Use your ${UNIVERSITY_NAME} Microsoft account, or use the email and password you registered with.`
                      : "Use the email and password you registered with."
                  : "Provide your name, email, password, and the registration token you were given.",
        [activeMode, browserMicrosoftSsoEnabled, teamsOnlyMode],
    );

    const isBusy = isSubmitting || teamsSsoLoading;

    let submitLabel = "Register";
    if (isBusy) {
        submitLabel = "Working...";
    } else if (activeMode === "login") {
        submitLabel = "Login";
    }

    const handleSubmit = useCallback(
        async (values: FormState) => {
            setError(undefined);
            clearAuthError();

            const passwordError = validatePasswords(values);
            if (passwordError !== undefined) {
                form.setError("password", {
                    message: passwordError,
                    type: "manual",
                });
                return;
            }

            try {
                await (activeMode === "login"
                    ? loginUser({
                          email: values.email,
                          password: values.password,
                      })
                    : registerUser({
                          name: values.name,
                          email: values.email,
                          password: values.password,
                          confirm_password: values.confirmPassword,
                          registration_token: values.registration_token,
                      }));

                await authenticate();
            } catch (error) {
                setError(
                    getAuthFormErrorMessage(
                        isApiError(error) ? error.detail : undefined,
                    ),
                );
            }
        },
        [authenticate, clearAuthError, form, activeMode, validatePasswords],
    );

    const toggleMode = useCallback(() => {
        setMode((prev) => (prev === "login" ? "register" : "login"));
        form.reset(initialFormState());
        setError(undefined);
        clearAuthError();
    }, [clearAuthError, form]);

    useEffect(() => {
        const currentUrl = new URL(window.location.href);
        if (currentUrl.searchParams.get("auth_error") === "microsoft_sso") {
            currentUrl.searchParams.delete("auth_error");
            window.history.replaceState(
                window.history.state,
                "",
                `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`,
            );
        }
    }, []);

    useEffect(() => {
        let active = true;
        if (!teamsOnlyMode) {
            void fetchAuthConfig().then(
                (config) => {
                    if (active) {
                        setBrowserMicrosoftSsoEnabled(
                            config.browser_microsoft_sso_enabled,
                        );
                        setPasswordRegistrationEnabled(
                            config.password_registration_enabled,
                        );
                    }
                },
                (error: unknown) => {
                    logger.warn(
                        "Failed to load authentication configuration",
                        error,
                    );
                },
            );
        }

        return (): void => {
            active = false;
        };
    }, [teamsOnlyMode]);

    useEffect(() => {
        if (sessionExpired) {
            form.reset(initialFormState());
        }
    }, [form, sessionExpired]);

    const handleTeamsSsoSignIn = useCallback(async () => {
        setError(undefined);
        clearAuthError();

        try {
            await signInWithTeamsSso();
        } catch (error) {
            const message =
                error instanceof Error
                    ? error.message
                    : "Microsoft Teams authentication failed";
            setError(message);
        }
    }, [clearAuthError, signInWithTeamsSso]);

    return (
        <div className="bg-background text-foreground flex min-h-screen flex-col">
            {sessionExpired && (
                <div className="px-4 pt-4">
                    <Alert>
                        <AlertDescription>
                            Your session has expired — please sign in again.
                        </AlertDescription>
                    </Alert>
                </div>
            )}
            <div className="flex flex-1 items-center justify-center px-4 py-6">
                <Card className="w-full max-w-sm">
                    <CardHeader>
                        <CardTitle className="text-2xl font-semibold">
                            {title}
                        </CardTitle>
                        <CardDescription className="text-muted-foreground">
                            {helperText}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {teamsOnlyMode ? (
                            <div className="flex flex-col gap-4">
                                {displayedError !== undefined &&
                                    displayedError !== "" && (
                                        <Alert variant="destructive">
                                            <AlertDescription>
                                                {displayedError}
                                            </AlertDescription>
                                        </Alert>
                                    )}

                                <Button
                                    className="w-full"
                                    disabled={isBusy}
                                    onClick={() => {
                                        void handleTeamsSsoSignIn();
                                    }}
                                    type="button"
                                >
                                    {teamsSsoLoading
                                        ? "Connecting to Teams..."
                                        : "Continue with Microsoft Teams"}
                                </Button>
                            </div>
                        ) : (
                            <form
                                className="flex flex-col gap-4"
                                onSubmit={(event) => {
                                    void form.handleSubmit(handleSubmit)(event);
                                }}
                            >
                                {activeMode === "login" &&
                                    browserMicrosoftSsoEnabled && (
                                        <div className="flex flex-col gap-3">
                                            <Button
                                                className="w-full"
                                                disabled={isBusy}
                                                onClick={signInWithMicrosoft}
                                                type="button"
                                                variant="outline"
                                            >
                                                Continue with Microsoft
                                            </Button>
                                            <p className="text-muted-foreground text-center text-sm">
                                                Or use email and password
                                            </p>
                                        </div>
                                    )}

                                <FieldGroup className="gap-4">
                                    {activeMode === "register" && (
                                        <Controller
                                            control={form.control}
                                            name="name"
                                            render={({ field, fieldState }) => (
                                                <Field
                                                    data-disabled={isBusy}
                                                    data-invalid={
                                                        fieldState.invalid
                                                    }
                                                >
                                                    <FieldLabel htmlFor="auth-name">
                                                        Name
                                                    </FieldLabel>
                                                    <Input
                                                        {...field}
                                                        aria-describedby={
                                                            fieldState.invalid
                                                                ? "auth-name-error"
                                                                : undefined
                                                        }
                                                        aria-invalid={
                                                            fieldState.invalid
                                                        }
                                                        disabled={isBusy}
                                                        id="auth-name"
                                                        placeholder="Jane Doe"
                                                        required
                                                    />
                                                    <FieldError
                                                        errors={[
                                                            fieldState.error,
                                                        ]}
                                                        id="auth-name-error"
                                                    />
                                                </Field>
                                            )}
                                        />
                                    )}

                                    <Controller
                                        control={form.control}
                                        name="email"
                                        render={({ field, fieldState }) => (
                                            <Field
                                                data-disabled={isBusy}
                                                data-invalid={
                                                    fieldState.invalid
                                                }
                                            >
                                                <FieldLabel htmlFor="auth-email">
                                                    Email
                                                </FieldLabel>
                                                <Input
                                                    {...field}
                                                    aria-describedby={
                                                        fieldState.invalid
                                                            ? "auth-email-error"
                                                            : undefined
                                                    }
                                                    aria-invalid={
                                                        fieldState.invalid
                                                    }
                                                    disabled={isBusy}
                                                    id="auth-email"
                                                    placeholder="you@example.com"
                                                    required
                                                    type="email"
                                                />
                                                <FieldError
                                                    errors={[fieldState.error]}
                                                    id="auth-email-error"
                                                />
                                            </Field>
                                        )}
                                    />

                                    <Controller
                                        control={form.control}
                                        name="password"
                                        render={({ field, fieldState }) => (
                                            <Field
                                                data-disabled={isBusy}
                                                data-invalid={
                                                    fieldState.invalid
                                                }
                                            >
                                                <FieldLabel htmlFor="auth-password">
                                                    Password
                                                </FieldLabel>
                                                <Input
                                                    {...field}
                                                    aria-describedby={
                                                        fieldState.invalid
                                                            ? "auth-password-error"
                                                            : undefined
                                                    }
                                                    aria-invalid={
                                                        fieldState.invalid
                                                    }
                                                    disabled={isBusy}
                                                    id="auth-password"
                                                    required
                                                    type="password"
                                                />
                                                <FieldError
                                                    errors={[fieldState.error]}
                                                    id="auth-password-error"
                                                />
                                            </Field>
                                        )}
                                    />

                                    {activeMode === "register" && (
                                        <Controller
                                            control={form.control}
                                            name="confirmPassword"
                                            render={({ field, fieldState }) => (
                                                <Field
                                                    data-disabled={isBusy}
                                                    data-invalid={
                                                        fieldState.invalid
                                                    }
                                                >
                                                    <FieldLabel htmlFor="auth-confirm-password">
                                                        Confirm password
                                                    </FieldLabel>
                                                    <Input
                                                        {...field}
                                                        aria-describedby={
                                                            fieldState.invalid
                                                                ? "auth-confirm-password-error"
                                                                : undefined
                                                        }
                                                        aria-invalid={
                                                            fieldState.invalid
                                                        }
                                                        disabled={isBusy}
                                                        id="auth-confirm-password"
                                                        required
                                                        type="password"
                                                    />
                                                    <FieldError
                                                        errors={[
                                                            fieldState.error,
                                                        ]}
                                                        id="auth-confirm-password-error"
                                                    />
                                                </Field>
                                            )}
                                        />
                                    )}

                                    {activeMode === "register" && (
                                        <Controller
                                            control={form.control}
                                            name="registration_token"
                                            render={({ field, fieldState }) => (
                                                <Field
                                                    data-disabled={isBusy}
                                                    data-invalid={
                                                        fieldState.invalid
                                                    }
                                                >
                                                    <FieldLabel htmlFor="auth-registration-token">
                                                        Registration token
                                                    </FieldLabel>
                                                    <Input
                                                        {...field}
                                                        aria-describedby={
                                                            fieldState.invalid
                                                                ? "auth-registration-token-error"
                                                                : undefined
                                                        }
                                                        aria-invalid={
                                                            fieldState.invalid
                                                        }
                                                        disabled={isBusy}
                                                        id="auth-registration-token"
                                                        required
                                                        type="password"
                                                    />
                                                    <FieldError
                                                        errors={[
                                                            fieldState.error,
                                                        ]}
                                                        id="auth-registration-token-error"
                                                    />
                                                </Field>
                                            )}
                                        />
                                    )}
                                </FieldGroup>

                                {displayedError !== undefined &&
                                    displayedError !== "" && (
                                        <Alert variant="destructive">
                                            <AlertDescription>
                                                {displayedError}
                                            </AlertDescription>
                                        </Alert>
                                    )}

                                {teamsSsoEnabled &&
                                    teamsAuthMode !== "outside" &&
                                    activeMode === "login" && (
                                        <Button
                                            className="w-full"
                                            disabled={isBusy}
                                            onClick={() => {
                                                void handleTeamsSsoSignIn();
                                            }}
                                            type="button"
                                            variant="outline"
                                        >
                                            {teamsSsoLoading
                                                ? "Connecting to Teams..."
                                                : "Continue with Microsoft Teams"}
                                        </Button>
                                    )}

                                <div className="flex items-center justify-between gap-4">
                                    <Button
                                        className="flex-1"
                                        disabled={isBusy}
                                        type="submit"
                                    >
                                        {submitLabel}
                                    </Button>
                                    {!sessionExpired &&
                                        passwordRegistrationEnabled && (
                                            <Button
                                                disabled={isBusy}
                                                onClick={toggleMode}
                                                type="button"
                                                variant="outline"
                                            >
                                                {activeMode === "login"
                                                    ? "Need an account? Register"
                                                    : "Have an account? Login"}
                                            </Button>
                                        )}
                                </div>
                            </form>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
};
