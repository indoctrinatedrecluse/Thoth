import { injectable } from '@theia/core/shared/inversify';
import {
    ThothCompilerProbe,
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest,
    ThothParserRule
} from '@thoth/extension-manager/lib/common/extension-types';

const PROBE_JAVA: ThothCompilerProbe = { id: 'java', name: 'JDK (javac)', executables: ['javac'], envVars: ['JAVA_HOME'], versionArgs: ['-version'] };
const PROBE_MVN: ThothCompilerProbe = { id: 'mvn', name: 'Apache Maven', executables: ['mvn'], envVars: ['MAVEN_HOME'], versionArgs: ['-version'] };
const PROBE_GRADLE: ThothCompilerProbe = { id: 'gradle', name: 'Gradle', executables: ['gradle'], envVars: ['GRADLE_HOME'], versionArgs: ['--version'] };
const PROBE_NODE: ThothCompilerProbe = { id: 'node', name: 'Node.js', executables: ['node'], envVars: ['NODE_HOME'], versionArgs: ['-v'] };

function makeStackExtension(
    id: string,
    name: string,
    description: string,
    compilerProbes: ThothCompilerProbe[],
    parserRules: ThothParserRule[],
    dependencies?: string[]
) {
    @injectable()
    class StackExtension implements ThothExtensionContribution {
        getManifest(): ThothExtensionManifest {
            return {
                id,
                name,
                description,
                kind: 'language',
                source: 'thoth-builtin',
                version: '0.1.0',
                author: 'Abhishek Mitra (indoctrinatedrecluse)',
                compilerProbes,
                parserRules,
                dependencies,
                licensePolicy: { tier: 'free' }
            };
        }
        activate(_ctx: ThothExtensionContext): void {}
    }
    return StackExtension;
}

export const SpringBootStackExtension = makeStackExtension(
    '@thoth/lang-spring-boot',
    'Spring Boot Stack Support',
    'Spring Boot Controllers, Services, JPA Entities, and application.yml/.properties snippets.',
    [PROBE_JAVA, PROBE_MVN],
    [
        { ruleId: 'spring-boot-java', languageId: 'java', fileExtensions: ['.java'], parserMode: 'custom', priority: 95 },
        { ruleId: 'spring-boot-props', languageId: 'properties', fileExtensions: ['.properties'], parserMode: 'custom', priority: 90 }
    ],
    ['@thoth/lang-java']
);

export const JakartaJaxRsStackExtension = makeStackExtension(
    '@thoth/lang-jakarta-jaxrs',
    'Jakarta EE & JAX-RS Support',
    'Jakarta Servlet, JAX-RS @Path/@Produces/@GET resources and web.xml snippets.',
    [PROBE_JAVA],
    [{ ruleId: 'jakarta-java', languageId: 'java', fileExtensions: ['.java'], parserMode: 'custom', priority: 85 }],
    ['@thoth/lang-java']
);

export const QuarkusMicronautStackExtension = makeStackExtension(
    '@thoth/lang-quarkus-micronaut',
    'Quarkus & Micronaut Stack Support',
    'Cloud-native Java CDI/Reactive REST resource snippets and Maven/Gradle probes.',
    [PROBE_MVN],
    [{ ruleId: 'quarkus-java', languageId: 'java', fileExtensions: ['.java'], parserMode: 'custom', priority: 80 }],
    ['@thoth/lang-java']
);

export const JspThymeleafStackExtension = makeStackExtension(
    '@thoth/lang-jsp-thymeleaf',
    'JSP & Thymeleaf Templates',
    'Monarch highlighting for .jsp/.tag and Thymeleaf th:each/th:if/th:text snippets.',
    [],
    [
        { ruleId: 'thoth-jsp-monarch', languageId: 'jsp', fileExtensions: ['.jsp', '.tag'], parserMode: 'monarch', priority: 100 },
        { ruleId: 'thymeleaf-html', languageId: 'html', fileExtensions: ['.html'], parserMode: 'custom', priority: 85 }
    ]
);

export const MavenGradleStackExtension = makeStackExtension(
    '@thoth/lang-maven-gradle',
    'Maven POM & Gradle DSL Support',
    'pom.xml dependency/plugin snippets and Gradle Groovy/Kotlin DSL snippets.',
    [PROBE_MVN, PROBE_GRADLE],
    [
        { ruleId: 'maven-pom-xml', languageId: 'xml', fileExtensions: ['.xml'], parserMode: 'custom', priority: 90 },
        { ruleId: 'gradle-dsl', languageId: 'groovy', fileExtensions: ['.gradle'], parserMode: 'custom', priority: 95 }
    ]
);

export const ReactNextJsStackExtension = makeStackExtension(
    '@thoth/lang-react-nextjs',
    'React & Next.js App Router Support',
    'React TSX/JSX hooks & components plus Next.js App Router route.ts/page.tsx snippets.',
    [PROBE_NODE],
    [{ ruleId: 'react-nextjs-tsx', languageId: 'typescriptreact', fileExtensions: ['.tsx', '.jsx'], parserMode: 'custom', priority: 95 }],
    ['@thoth/lang-jsts']
);

export const VueStackExtension = makeStackExtension(
    '@thoth/lang-vue',
    'Vue 3 SFC Support',
    'Monarch highlighting for .vue Single File Components and Composition API snippets.',
    [PROBE_NODE],
    [{ ruleId: 'thoth-vue-monarch', languageId: 'vue', fileExtensions: ['.vue'], parserMode: 'monarch', priority: 100 }],
    ['@thoth/lang-jsts']
);

export const AngularStackExtension = makeStackExtension(
    '@thoth/lang-angular',
    'Angular Standalone Stack Support',
    'Angular @Component, @Injectable, signals, and template syntax snippets.',
    [PROBE_NODE],
    [{ ruleId: 'angular-ts', languageId: 'typescript', fileExtensions: ['.ts'], parserMode: 'custom', priority: 85 }],
    ['@thoth/lang-jsts']
);

export const SvelteStackExtension = makeStackExtension(
    '@thoth/lang-svelte',
    'Svelte 5 Stack Support',
    'Monarch highlighting for .svelte files and Svelte 5 runes ($state/$derived) snippets.',
    [PROBE_NODE],
    [{ ruleId: 'thoth-svelte-monarch', languageId: 'svelte', fileExtensions: ['.svelte'], parserMode: 'monarch', priority: 100 }],
    ['@thoth/lang-jsts']
);

export const TailwindStackExtension = makeStackExtension(
    '@thoth/lang-tailwind',
    'Tailwind CSS & Vite Support',
    'Tailwind directives, utility layouts, and Vite configuration snippets.',
    [],
    [{ ruleId: 'tailwind-css', languageId: 'css', fileExtensions: ['.css'], parserMode: 'custom', priority: 88 }]
);

export const ExpressFastifyStackExtension = makeStackExtension(
    '@thoth/lang-express-fastify',
    'Express & Fastify Backend Support',
    'Node.js REST routers, middleware, and error-handling snippets.',
    [PROBE_NODE],
    [{ ruleId: 'express-ts', languageId: 'typescript', fileExtensions: ['.ts', '.js'], parserMode: 'custom', priority: 82 }],
    ['@thoth/lang-jsts']
);

export const NestJsStackExtension = makeStackExtension(
    '@thoth/lang-nestjs',
    'NestJS Backend Stack Support',
    'NestJS @Controller, @Injectable, @Module, and DTO validation snippets.',
    [PROBE_NODE],
    [{ ruleId: 'nestjs-ts', languageId: 'typescript', fileExtensions: ['.ts'], parserMode: 'custom', priority: 84 }],
    ['@thoth/lang-jsts']
);

export const PrismaStackExtension = makeStackExtension(
    '@thoth/lang-prisma',
    'Prisma ORM Schema Support',
    'Monarch highlighting for .prisma schemas and model/datasource/relation snippets.',
    [],
    [{ ruleId: 'thoth-prisma-monarch', languageId: 'prisma', fileExtensions: ['.prisma'], parserMode: 'monarch', priority: 100 }]
);

export const GraphQlStackExtension = makeStackExtension(
    '@thoth/lang-graphql',
    'GraphQL Schema & Query Support',
    'Monarch highlighting for .graphql/.gql files and Query/Mutation/Type snippets.',
    [],
    [{ ruleId: 'thoth-graphql-monarch', languageId: 'graphql', fileExtensions: ['.graphql', '.gql'], parserMode: 'monarch', priority: 100 }]
);

export const ALL_STACK_EXTENSIONS = [
    SpringBootStackExtension,
    JakartaJaxRsStackExtension,
    QuarkusMicronautStackExtension,
    JspThymeleafStackExtension,
    MavenGradleStackExtension,
    ReactNextJsStackExtension,
    VueStackExtension,
    AngularStackExtension,
    SvelteStackExtension,
    TailwindStackExtension,
    ExpressFastifyStackExtension,
    NestJsStackExtension,
    PrismaStackExtension,
    GraphQlStackExtension
];
